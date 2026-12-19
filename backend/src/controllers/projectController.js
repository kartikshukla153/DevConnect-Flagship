import mongoose from "mongoose";
import axios from "axios";

import Project from "../models/project.js";
import Notification from "../models/Notification.js";
import Task from "../models/Task.js";
import Activity from "../models/Activity.js";
import User from "../models/User.js";
import ProjectMessage from "../models/ProjectMessage.js";
import TaskComment from "../models/TaskComment.js";
import Invitation from "../models/Invitation.js";

import { emitProjectMemberJoined, removeUserFromProjectRoom, getIO } from "../socket/socket.js";
import { isValidGitHubRepositoryParts, parseGitHubRepositoryUrl } from "../utils/githubRepository.js";

/*
===========================================================
PROJECT CONTROLLER
===========================================================

Engineering principles:

1. Authentication is never trusted from the client.
2. Authorization is enforced server-side.
3. ObjectIds are validated before database operations.
4. Public endpoints do not expose private project/member data.
5. Core business mutations are completed before secondary
   systems such as notifications are attempted.
6. Realtime events are emitted only after persistence.
7. Database errors are logged server-side, not exposed.
8. Existing API response contracts are preserved.
9. Project/member/task relationships remain consistent.
10. Validation prevents malformed state from entering MongoDB.
===========================================================
*/

const MAX_TITLE_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 5000;
const MAX_OVERVIEW_LENGTH = 10000;
const MAX_TECH_STACK_ITEMS = 30;
const MAX_TECH_STACK_ITEM_LENGTH = 80;
const MAX_ROLES_ITEMS = 20;
const MAX_ROLE_LENGTH = 100;
const MAX_WEEKS = 520;

const ALLOWED_PROJECT_STATUSES = [
  "open",
  "closed",
  "in-progress",
];

const ALLOWED_DIFFICULTIES = [
  "beginner",
  "easy",
  "medium",
  "hard",
  "advanced",
  "expert",
];

const normalizeDifficulty = (value) => {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return "";
  }

  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toLowerCase();

  if (normalized === "intermediate") {
    return "medium";
  }

  return normalized;
};
const ALLOWED_MEMBER_ROLES = [
  "admin",
  "member",
];

/* =========================================================
   GENERIC HELPERS
========================================================= */

const isValidObjectId = (value) => {
  return mongoose.isValidObjectId(value);
};

const normalizeString = (value) => {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim();
};

const normalizeOptionalString = (value) => {
  if (
    value === undefined ||
    value === null
  ) {
    return "";
  }

  return normalizeString(value);
};

const normalizeArray = (value) => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(
      (item) =>
        typeof item === "string"
    )
    .map((item) => item.trim())
    .filter(Boolean);
};

const getUserId = (req) => {
  return req.user?._id?.toString() || null;
};

const requireAuthenticatedUser = (
  req,
  res
) => {
  if (!req.user?._id) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });

    return false;
  }

  return true;
};

const getSafeErrorMessage = (
  error,
  fallback
) => {
  if (
    error?.name === "ValidationError" ||
    error?.name === "CastError"
  ) {
    return "Invalid request data";
  }

  return fallback;
};

const findProject = async (projectId) => {
  if (
    !projectId ||
    !isValidObjectId(projectId)
  ) {
    const error = new Error(
      "INVALID_PROJECT_ID"
    );

    error.code = "INVALID_PROJECT_ID";

    throw error;
  }

  const project =
    await Project.findById(projectId);

  if (!project) {
    const error = new Error(
      "PROJECT_NOT_FOUND"
    );

    error.code = "PROJECT_NOT_FOUND";

    throw error;
  }

  return project;
};

const getProjectMember = (project, userId) => {
  if (!project || !userId) {
    return null;
  }

  return (
    project.members.find((member) => {
      const memberUserId = member.user?._id ?? member.user;

      return (
        memberUserId?.toString() === userId.toString()
      );
    }) || null
  );
};

const isProjectMember = (
  project,
  userId
) => {
  return Boolean(
    getProjectMember(
      project,
      userId
    )
  );
};

const isProjectOwner = (
  project,
  userId
) => {
  if (!project || !userId) {
    return false;
  }

  return (
    project.creator?.toString() ===
    userId.toString()
  );
};

const hasProjectRole = (
  project,
  userId,
  roles
) => {
  const member =
    getProjectMember(
      project,
      userId
    );

  return Boolean(
    member &&
      roles.includes(member.role)
  );
};

/*
===========================================================
ACTIVITY

Activity is an audit/history feature. It must never cause a
successful core business mutation to become a failure.
===========================================================
*/

async function createActivity({
  project,
  user,
  type,
  message,
}) {
  try {
    await Activity.create({
      project,
      user,
      type,
      message,
    });
  } catch (error) {
    console.error(
      "Activity creation failed:",
      error
    );
  }
}

/*
===========================================================
NOTIFICATION

Notifications are secondary to the core mutation.

If notification persistence fails, the project state should
remain successful and consistent.
===========================================================
*/

async function createNotification({
  recipient,
  sender,
  type,
  message,
  relatedProject = null,
}) {
  try {
    const notification = await Notification.create({
      recipient,
      sender,
      type,
      message,
      relatedProject,
    });
    const populatedNotification = await Notification.findById(notification._id)
      .populate("sender", "name profilePicture")
      .lean();

    try {
      getIO().to(`user:${recipient.toString()}`).emit("newNotification", populatedNotification);
    } catch (socketError) {
      console.error("PROJECT NOTIFICATION SOCKET DELIVERY FAILED:", {
        name: socketError?.name,
        code: socketError?.code,
      });
    }
  } catch (error) {
    console.error("PROJECT NOTIFICATION PERSISTENCE FAILED:", {
      name: error?.name,
      code: error?.code,
    });
  }
}

/*
===========================================================
PROJECT RESPONSE SANITIZATION

Public project responses should not expose:
- pending invitations
- join requests

Those are private workflow state.
===========================================================
*/

const sanitizePublicProject = (
  project
) => {
  const data = project.toObject
    ? project.toObject()
    : { ...project };

  delete data.pendingInvites;
  delete data.joinRequests;

  return data;
};

/*
===========================================================
PROJECT INPUT VALIDATION
===========================================================
*/

const validateProjectFields = ({
  title,
  description,
  overview,
  techStack,
  rolesNeeded,
  status,
  estimatedWeeks,
  difficulty,
}) => {
  const normalizedTitle =
    normalizeString(title);

  const normalizedDescription =
    normalizeString(description);

  const normalizedOverview =
    normalizeOptionalString(
      overview
    );

  if (!normalizedTitle) {
    return {
      error: "Project title is required",
    };
  }

  if (
    normalizedTitle.length >
    MAX_TITLE_LENGTH
  ) {
    return {
      error: `Project title cannot exceed ${MAX_TITLE_LENGTH} characters`,
    };
  }

  if (!normalizedDescription) {
    return {
      error:
        "Project description is required",
    };
  }

  if (
    normalizedDescription.length >
    MAX_DESCRIPTION_LENGTH
  ) {
    return {
      error: `Project description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters`,
    };
  }

  if (
    normalizedOverview.length >
    MAX_OVERVIEW_LENGTH
  ) {
    return {
      error: `Project overview cannot exceed ${MAX_OVERVIEW_LENGTH} characters`,
    };
  }

  const normalizedTechStack =
    normalizeArray(techStack);

  if (
    normalizedTechStack.length >
    MAX_TECH_STACK_ITEMS
  ) {
    return {
      error: `Tech stack cannot contain more than ${MAX_TECH_STACK_ITEMS} items`,
    };
  }

  if (
    normalizedTechStack.some(
      (item) =>
        item.length >
        MAX_TECH_STACK_ITEM_LENGTH
    )
  ) {
    return {
      error: `Each technology cannot exceed ${MAX_TECH_STACK_ITEM_LENGTH} characters`,
    };
  }

  const normalizedRoles =
    normalizeArray(rolesNeeded);

  if (
    normalizedRoles.length >
    MAX_ROLES_ITEMS
  ) {
    return {
      error: `Roles cannot contain more than ${MAX_ROLES_ITEMS} items`,
    };
  }

  if (
    normalizedRoles.some(
      (role) =>
        role.length > MAX_ROLE_LENGTH
    )
  ) {
    return {
      error: `Each role cannot exceed ${MAX_ROLE_LENGTH} characters`,
    };
  }

  if (
    status !== undefined &&
    status !== null &&
    !ALLOWED_PROJECT_STATUSES.includes(
      status
    )
  ) {
    return {
      error: "Invalid project status",
    };
  }

  const normalizedDifficulty =
    normalizeDifficulty(difficulty);

  if (
    normalizedDifficulty === null ||
    (
      normalizedDifficulty !== "" &&
      !ALLOWED_DIFFICULTIES.includes(
        normalizedDifficulty
      )
    )
  ) {
    return {
      error: "Invalid project difficulty",
    };
  }

  if (
    estimatedWeeks !== undefined &&
    estimatedWeeks !== null &&
    estimatedWeeks !== ""
  ) {
    const weeks =
      Number(estimatedWeeks);

    if (
      !Number.isFinite(weeks) ||
      !Number.isInteger(weeks) ||
      weeks < 0 ||
      weeks > MAX_WEEKS
    ) {
      return {
        error: `Estimated weeks must be an integer between 0 and ${MAX_WEEKS}`,
      };
    }
  }

  return {
    value: {
      title: normalizedTitle,
      description:
        normalizedDescription,
      overview: normalizedOverview,
      techStack:
        normalizedTechStack,
      rolesNeeded:
        normalizedRoles,
      status:
        status || "open",
      estimatedWeeks:
        estimatedWeeks === undefined ||
        estimatedWeeks === null ||
        estimatedWeeks === ""
          ? 0
          : Number(estimatedWeeks),
      difficulty: normalizedDifficulty,
    },
  };
};

/*
===========================================================
URL VALIDATION
===========================================================
*/

const isValidHttpUrl = (value) => {
  if (typeof value !== "string" || value.length > 500) return false;

  try {
    const url = new URL(value);

    return (
      ["http:", "https:"].includes(url.protocol) &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
};



/*
===========================================================
CREATE PROJECT
===========================================================
*/

export const createProject = async (
  req,
  res
) => {
  try {
    if (
      !requireAuthenticatedUser(
        req,
        res
      )
    ) {
      return;
    }

    const {
      title,
      description,
      overview,
      techStack,
      rolesNeeded,
      status,
      githubRepo,
      liveLink,
      estimatedWeeks,
      difficulty,
    } = req.body || {};

    const validation =
      validateProjectFields({
        title,
        description,
        overview,
        techStack,
        rolesNeeded,
        status,
        estimatedWeeks,
        difficulty,
      });

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error,
      });
    }

    const normalizedGithubRepo =
      normalizeOptionalString(
        githubRepo
      );

    const normalizedLiveLink =
      normalizeOptionalString(
        liveLink
      );

    if (
      normalizedGithubRepo &&
      !isValidHttpUrl(
        normalizedGithubRepo
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid GitHub repository URL",
      });
    }

    if (
      normalizedLiveLink &&
      !isValidHttpUrl(
        normalizedLiveLink
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid live URL",
      });
    }

    const project =
      await Project.create({
        creator: req.user._id,

        ...validation.value,

        githubRepo:
          normalizedGithubRepo,

        liveLink:
          normalizedLiveLink,

        members: [
          {
            user: req.user._id,
            role: "owner",
          },
        ],

        pendingInvites: [],
        joinRequests: [],
      });

    await createActivity({
      project: project._id,
      user: req.user._id,
      type: "project_created",
      message: `${req.user.name} created the project`,
    });

    return res.status(201).json({
      success: true,
      project,
    });
  } catch (error) {
    console.error(
      "CREATE PROJECT ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: getSafeErrorMessage(
        error,
        "Unable to create project"
      ),
    });
  }
};

/*
===========================================================
GET ALL PROJECTS

This is a discovery endpoint.

Do not expose:
- email addresses
- pending invitations
- join requests
===========================================================
*/

export const getAllProjects = async (req, res) => {
  try {
    const requestedPage = Number.parseInt(req.query.page, 10);
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const page = Number.isInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, 1_000)
      : 1;
    const limit = Number.isInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(requestedLimit, 50)
      : 50;
    const skip = (page - 1) * limit;

    const [totalProjects, projects] = await Promise.all([
      Project.countDocuments(),
      Project.find()
        .populate("creator", "name profilePicture headline")
        .populate("members.user", "name profilePicture headline")
        .select("-pendingInvites -joinRequests -aiDocumentation")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const totalPages = Math.max(Math.ceil(totalProjects / limit), 1);
    return res.status(200).json({
      success: true,
      page,
      limit,
      totalProjects,
      totalPages,
      hasMore: page < totalPages,
      count: projects.length,
      projects,
    });
  } catch (error) {
    console.error("GET ALL PROJECTS ERROR:", {
      name: error?.name,
      code: error?.code,
    });

    return res.status(500).json({
      success: false,
      message: "Unable to load projects right now.",
    });
  }
};

/*
===========================================================
GET SINGLE PROJECT

Public project details contain only public project/member
information.

Private invitation/request workflow state is excluded.
===========================================================
*/

export const getSingleProject =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid project ID",
        });
      }

      const project =
        await Project.findById(id)
          .populate(
            "creator",
            "name profilePicture headline"
          )
          .populate(
            "members.user",
            "name profilePicture headline skills"
          )
          .select(
            "-pendingInvites -joinRequests -aiDocumentation"
          );

      if (!project) {
        return res.status(404).json({
          success: false,
          message:
            "Project not found",
        });
      }

      return res.status(200).json({
        success: true,
        project,
      });
    } catch (error) {
      console.error(
        "GET SINGLE PROJECT ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to load project",
      });
    }
  };

/*
===========================================================
REQUEST TO JOIN PROJECT
===========================================================
*/

export const requestToJoinProject =
  async (req, res) => {
    try {
      if (!requireAuthenticatedUser(req, res)) return;

      const { id: projectId } = req.params;
      if (!isValidObjectId(projectId)) {
        return res.status(400).json({ success: false, message: "Invalid project ID" });
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }

      const userId = getUserId(req);
      if (isProjectMember(project, userId)) {
        return res.status(400).json({
          success: false,
          message: "You are already a member of this project",
        });
      }

      if (project.status === "closed") {
        return res.status(400).json({
          success: false,
          message: "This project is not accepting join requests",
        });
      }

      const update = await Project.updateOne(
        {
          _id: projectId,
          status: { $ne: "closed" },
          "members.user": { $ne: userId },
          "pendingInvites.user": { $ne: userId },
          joinRequests: { $ne: userId },
        },
        { $addToSet: { joinRequests: req.user._id } }
      );

      if (update.modifiedCount !== 1) {
        const latest = await Project.findById(projectId)
          .select("status members pendingInvites joinRequests")
          .lean();

        if (!latest) {
          return res.status(404).json({ success: false, message: "Project not found" });
        }
        if (latest.status === "closed") {
          return res.status(400).json({
            success: false,
            message: "This project is not accepting join requests",
          });
        }
        if (latest.members.some((member) => member.user?.toString() === userId)) {
          return res.status(400).json({
            success: false,
            message: "You are already a member of this project",
          });
        }
        if (latest.pendingInvites.some((invite) => invite.user?.toString() === userId)) {
          return res.status(400).json({
            success: false,
            message: "You already have a pending invitation",
          });
        }
        return res.status(409).json({
          success: false,
          message: "Join request already sent",
        });
      }

      await createNotification({
        recipient: project.creator,
        sender: req.user._id,
        type: "project_join_request",
        message: `${req.user.name} requested to join your project`,
        relatedProject: project._id,
      });

      await createActivity({
        project: project._id,
        user: req.user._id,
        type: "join_request",
        message: `${req.user.name} requested to join the project`,
      });

      return res.status(200).json({
        success: true,
        message: "Join request sent successfully",
      });
    } catch (error) {
      console.error("REQUEST TO JOIN PROJECT ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to send join request",
      });
    }
  };

export const approveJoinRequest =
  async (req, res) => {
    try {
      if (!requireAuthenticatedUser(req, res)) return;

      const { projectId, userId } = req.params;
      if (!isValidObjectId(projectId) || !isValidObjectId(userId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid project or user ID",
        });
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }

      if (!hasProjectRole(project, req.user._id, ["owner", "admin"])) {
        return res.status(403).json({
          success: false,
          message: "Only owner or admin can approve join requests",
        });
      }

      if (!project.joinRequests.some((user) => user.toString() === userId)) {
        return res.status(404).json({ success: false, message: "Join request not found" });
      }

      if (isProjectMember(project, userId)) {
        await Project.updateOne(
          { _id: projectId, joinRequests: userId },
          {
            $pull: {
              joinRequests: userId,
              pendingInvites: { user: userId },
            },
          }
        );
        return res.status(409).json({
          success: false,
          message: "User is already a project member",
        });
      }

      const updatedProject = await Project.findOneAndUpdate(
        {
          _id: projectId,
          joinRequests: userId,
          "members.user": { $ne: userId },
          members: {
            $elemMatch: {
              user: req.user._id,
              role: { $in: ["owner", "admin"] },
            },
          },
        },
        {
          $pull: {
            joinRequests: userId,
            pendingInvites: { user: userId },
          },
          $push: {
            members: { user: userId, role: "member" },
          },
        },
        { new: true }
      );

      if (!updatedProject) {
        return res.status(409).json({
          success: false,
          message: "Join request or project membership changed; refresh and try again",
        });
      }

      await createNotification({
        recipient: userId,
        sender: req.user._id,
        type: "project_invite",
        message: `Your request to join "${updatedProject.title}" was accepted`,
        relatedProject: updatedProject._id,
      });

      await createActivity({
        project: updatedProject._id,
        user: req.user._id,
        type: "member_joined",
        message: `${req.user.name} approved a join request`,
      });

      try {
        emitProjectMemberJoined(updatedProject._id, { user: userId, role: "member" });
      } catch (socketError) {
        console.error("PROJECT MEMBER EVENT FAILED:", socketError?.message || socketError);
      }

      return res.status(200).json({ success: true, message: "Join request approved" });
    } catch (error) {
      console.error("APPROVE JOIN REQUEST ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to approve join request",
      });
    }
  };

export const rejectJoinRequest =
  async (req, res) => {
    try {
      if (!requireAuthenticatedUser(req, res)) return;

      const { projectId, userId } = req.params;
      if (!isValidObjectId(projectId) || !isValidObjectId(userId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid project or user ID",
        });
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }

      if (!hasProjectRole(project, req.user._id, ["owner", "admin"])) {
        return res.status(403).json({
          success: false,
          message: "Only owner or admin can reject join requests",
        });
      }

      const update = await Project.updateOne(
        {
          _id: projectId,
          joinRequests: userId,
          members: {
            $elemMatch: {
              user: req.user._id,
              role: { $in: ["owner", "admin"] },
            },
          },
        },
        { $pull: { joinRequests: userId } }
      );

      if (update.modifiedCount !== 1) {
        return res.status(409).json({
          success: false,
          message: "Join request or project permissions changed; refresh and try again",
        });
      }

      await createNotification({
        recipient: userId,
        sender: req.user._id,
        type: "connection_rejected",
        message: `Your request to join "${project.title}" was rejected`,
        relatedProject: project._id,
      });

      await createActivity({
        project: project._id,
        user: req.user._id,
        type: "join_request_rejected",
        message: `${req.user.name} rejected a join request`,
      });

      return res.status(200).json({
        success: true,
        message: "Join request rejected",
      });
    } catch (error) {
      console.error("REJECT JOIN REQUEST ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to reject join request",
      });
    }
  };

export const inviteDeveloperToProject =
  async (req, res) => {
    try {
      if (!requireAuthenticatedUser(req, res)) return;

      const { projectId, userId } = req.params;
      if (!isValidObjectId(projectId) || !isValidObjectId(userId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid project or user ID",
        });
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }

      if (!hasProjectRole(project, req.user._id, ["owner", "admin"])) {
        return res.status(403).json({
          success: false,
          message: "Only owner or admin can invite developers",
        });
      }

      const targetUser = await User.findById(userId).select("_id name");
      if (!targetUser) {
        return res.status(404).json({ success: false, message: "Developer not found" });
      }

      if (targetUser._id.toString() === req.user._id.toString()) {
        return res.status(400).json({ success: false, message: "You cannot invite yourself" });
      }

      if (isProjectMember(project, userId)) {
        return res.status(409).json({
          success: false,
          message: "Developer is already a member of this project",
        });
      }

      const updatedProject = await Project.findOneAndUpdate(
        {
          _id: projectId,
          "members.user": { $ne: userId },
          "pendingInvites.user": { $ne: userId },
          members: {
            $elemMatch: {
              user: req.user._id,
              role: { $in: ["owner", "admin"] },
            },
          },
        },
        {
          $pull: { joinRequests: userId },
          $push: {
            pendingInvites: {
              user: userId,
              invitedAt: new Date(),
            },
          },
        },
        { new: true }
      );

      if (!updatedProject) {
        const latest = await Project.findById(projectId)
          .select("members pendingInvites")
          .lean();

        if (!latest) {
          return res.status(404).json({ success: false, message: "Project not found" });
        }
        if (latest.members.some((member) => member.user?.toString() === userId)) {
          return res.status(409).json({
            success: false,
            message: "Developer is already a member of this project",
          });
        }
        return res.status(409).json({
          success: false,
          message: "Invitation already sent or your project permissions changed",
        });
      }

      await createNotification({
        recipient: userId,
        sender: req.user._id,
        type: "project_invite",
        message: `${req.user.name} invited you to join "${updatedProject.title}"`,
        relatedProject: updatedProject._id,
      });

      await createActivity({
        project: updatedProject._id,
        user: req.user._id,
        type: "invite_sent",
        message: `${req.user.name} invited ${targetUser.name} to join the project`,
      });

      return res.status(200).json({
        success: true,
        message: "Developer invited successfully",
      });
    } catch (error) {
      console.error("INVITE DEVELOPER ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to invite developer",
      });
    }
  };

export const acceptProjectInvite =
  async (req, res) => {
    try {
      if (!requireAuthenticatedUser(req, res)) return;

      const { projectId } = req.params;
      const userId = getUserId(req);

      if (!isValidObjectId(projectId)) {
        return res.status(400).json({ success: false, message: "Invalid project ID" });
      }

      const updatedProject = await Project.findOneAndUpdate(
        {
          _id: projectId,
          "pendingInvites.user": userId,
          "members.user": { $ne: userId },
        },
        {
          $pull: { pendingInvites: { user: userId } },
          $push: { members: { user: userId, role: "member" } },
        },
        { new: true }
      );

      if (!updatedProject) {
        const project = await Project.findById(projectId)
          .select("creator members pendingInvites")
          .lean();

        if (!project) {
          return res.status(404).json({ success: false, message: "Project not found" });
        }
        if (project.members.some((member) => member.user?.toString() === userId)) {
          return res.status(409).json({
            success: false,
            message: "You are already a member of this project",
          });
        }
        return res.status(404).json({ success: false, message: "Invite not found" });
      }

      try {
        emitProjectMemberJoined(updatedProject._id, { user: userId, role: "member" });
      } catch (socketError) {
        console.error("PROJECT MEMBER SOCKET EVENT FAILED:", socketError?.message || socketError);
      }

      await createNotification({
        recipient: updatedProject.creator,
        sender: userId,
        type: "project_invite",
        message: "A developer accepted your project invite",
        relatedProject: updatedProject._id,
      });

      await createActivity({
        project: updatedProject._id,
        user: userId,
        type: "invite_accepted",
        message: `${req.user.name} accepted the project invitation`,
      });

      await createActivity({
        project: updatedProject._id,
        user: userId,
        type: "member_joined",
        message: `${req.user.name} joined the project`,
      });

      return res.status(200).json({
        success: true,
        message: "Project invite accepted successfully",
      });
    } catch (error) {
      console.error("ACCEPT PROJECT INVITE ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to accept project invitation",
      });
    }
  };

export const rejectProjectInvite =
  async (req, res) => {
    try {
      if (!requireAuthenticatedUser(req, res)) return;

      const { projectId } = req.params;
      const userId = getUserId(req);

      if (!isValidObjectId(projectId)) {
        return res.status(400).json({ success: false, message: "Invalid project ID" });
      }

      const project = await Project.findOneAndUpdate(
        { _id: projectId, "pendingInvites.user": userId },
        { $pull: { pendingInvites: { user: userId } } },
        { new: true }
      );

      if (!project) {
        return res.status(404).json({
          success: false,
          message: "Project invitation not found",
        });
      }

      await createActivity({
        project: project._id,
        user: userId,
        type: "invite_rejected",
        message: `${req.user.name} rejected the project invitation`,
      });

      return res.status(200).json({
        success: true,
        message: "Project invite rejected successfully",
      });
    } catch (error) {
      console.error("REJECT PROJECT INVITE ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to reject project invitation",
      });
    }
  };

export const deleteProject =
  async (req, res) => {
    const session =
      await mongoose.startSession();

    try {
      if (
        !requireAuthenticatedUser(
          req,
          res
        )
      ) {
        await session.endSession();
        return;
      }

      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        await session.endSession();

        return res.status(400).json({
          success: false,
          message:
            "Invalid project ID",
        });
      }

      const project =
        await Project.findById(id);

      if (!project) {
        await session.endSession();

        return res.status(404).json({
          success: false,
          message:
            "Project not found",
        });
      }

      if (
        !isProjectOwner(
          project,
          req.user._id
        )
      ) {
        await session.endSession();

        return res.status(403).json({
          success: false,
          message:
            "Only the project owner can delete this project",
        });
      }

      await session.withTransaction(
        async () => {
          await Task.deleteMany(
            {
              project: id,
            },
            { session }
          );

          await TaskComment.deleteMany(
            {
              project: id,
            },
            { session }
          );

          await ProjectMessage.deleteMany(
            {
              project: id,
            },
            { session }
          );

          await Invitation.deleteMany(
            {
              project: id,
            },
            { session }
          );

          await Notification.deleteMany(
            {
              relatedProject: id,
            },
            { session }
          );

          await Activity.deleteMany(
            {
              project: id,
            },
            { session }
          );

          await Project.deleteOne(
            {
              _id: id,
            },
            { session }
          );
        }
      );

      await session.endSession();

      return res.status(200).json({
        success: true,
        message:
          "Project deleted successfully",
      });
    } catch (error) {
      await session.endSession();

      console.error(
        "DELETE PROJECT ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to delete project",
      });
    }
  };

/*
===========================================================
UPDATE PROJECT
===========================================================
*/

export const updateProject =
  async (req, res) => {
    try {
      if (
        !requireAuthenticatedUser(
          req,
          res
        )
      ) {
        return;
      }

      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid project ID",
        });
      }

      const project =
        await Project.findById(id);

      if (!project) {
        return res.status(404).json({
          success: false,
          message:
            "Project not found",
        });
      }

      if (
        !isProjectOwner(
          project,
          req.user._id
        )
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only the project owner can update this project",
        });
      }

      const {
        title,
        description,
        overview,
        difficulty,
        estimatedWeeks,
        githubRepo,
        liveLink,
      } = req.body || {};

      /*
        Partial update:
        only supplied fields are modified.
      */

      if (title !== undefined) {
        const normalizedTitle =
          normalizeString(title);

        if (!normalizedTitle) {
          return res.status(400).json({
            success: false,
            message:
              "Project title cannot be empty",
          });
        }

        if (
          normalizedTitle.length >
          MAX_TITLE_LENGTH
        ) {
          return res.status(400).json({
            success: false,
            message: `Project title cannot exceed ${MAX_TITLE_LENGTH} characters`,
          });
        }

        project.title =
          normalizedTitle;
      }

      if (
        description !==
        undefined
      ) {
        const normalizedDescription =
          normalizeString(
            description
          );

        if (
          !normalizedDescription
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Project description cannot be empty",
          });
        }

        if (
          normalizedDescription.length >
          MAX_DESCRIPTION_LENGTH
        ) {
          return res.status(400).json({
            success: false,
            message: `Project description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters`,
          });
        }

        project.description =
          normalizedDescription;
      }

      if (
        overview !== undefined
      ) {
        const normalizedOverview =
          normalizeOptionalString(
            overview
          );

        if (
          normalizedOverview.length >
          MAX_OVERVIEW_LENGTH
        ) {
          return res.status(400).json({
            success: false,
            message: `Project overview cannot exceed ${MAX_OVERVIEW_LENGTH} characters`,
          });
        }

        project.overview =
          normalizedOverview;
      }

      if (difficulty !== undefined) {
        const normalizedDifficulty =
          normalizeDifficulty(difficulty);

        if (
          normalizedDifficulty === null ||
          (
            normalizedDifficulty !== "" &&
            !ALLOWED_DIFFICULTIES.includes(
              normalizedDifficulty
            )
          )
        ) {
          return res.status(400).json({
            success: false,
            message: "Invalid project difficulty",
          });
        }

        project.difficulty = normalizedDifficulty;
      }

      if (
        estimatedWeeks !==
        undefined
      ) {
        if (
          estimatedWeeks ===
          null ||
          estimatedWeeks === ""
        ) {
          project.estimatedWeeks =
            0;
        } else {
          const weeks =
            Number(
              estimatedWeeks
            );

          if (
            !Number.isFinite(
              weeks
            ) ||
            !Number.isInteger(
              weeks
            ) ||
            weeks < 0 ||
            weeks > MAX_WEEKS
          ) {
            return res.status(400).json({
              success: false,
              message: `Estimated weeks must be an integer between 0 and ${MAX_WEEKS}`,
            });
          }

          project.estimatedWeeks =
            weeks;
        }
      }

      if (
        githubRepo !== undefined
      ) {
        const normalizedGithubRepo =
          normalizeOptionalString(
            githubRepo
          );

        if (
          normalizedGithubRepo &&
          !isValidHttpUrl(
            normalizedGithubRepo
          )
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid GitHub repository URL",
          });
        }

        project.githubRepo =
          normalizedGithubRepo;
      }

      if (
        liveLink !== undefined
      ) {
        const normalizedLiveLink =
          normalizeOptionalString(
            liveLink
          );

        if (
          normalizedLiveLink &&
          !isValidHttpUrl(
            normalizedLiveLink
          )
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid live URL",
          });
        }

        project.liveLink =
          normalizedLiveLink;
      }

      await project.save();

      await createActivity({
        project:
          project._id,
        user:
          req.user._id,
        type:
          "project_updated",
        message: `${req.user.name} updated the project details`,
      });

      return res.status(200).json({
        success: true,
        project,
      });
    } catch (error) {
      console.error(
        "UPDATE PROJECT ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          getSafeErrorMessage(
            error,
            "Unable to update project"
          ),
      });
    }
  };

/*
===========================================================
PROJECT DASHBOARD ANALYTICS
===========================================================
*/

export const getProjectDashboard =
  async (req, res) => {
    try {
      if (
        !requireAuthenticatedUser(
          req,
          res
        )
      ) {
        return;
      }

      const {
        projectId,
      } = req.params;

      if (
        !isValidObjectId(
          projectId
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid project ID",
        });
      }

      const project =
        await Project.findById(
          projectId
        ).select(
          "title members"
        );

      if (!project) {
        return res.status(404).json({
          success: false,
          message:
            "Project not found",
        });
      }

      if (
        !isProjectMember(
          project,
          req.user._id
        )
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You are not a member of this project",
        });
      }

      const [taskStats] = await Task.aggregate([
        { $match: { project: new mongoose.Types.ObjectId(projectId) } },
        {
          $group: {
            _id: null,
            totalTasks: { $sum: 1 },
            todoTasks: {
              $sum: { $cond: [{ $eq: ["$status", "todo"] }, 1, 0] },
            },
            inProgressTasks: {
              $sum: { $cond: [{ $eq: ["$status", "in-progress"] }, 1, 0] },
            },
            reviewTasks: {
              $sum: { $cond: [{ $eq: ["$status", "review"] }, 1, 0] },
            },
            completedTasks: {
              $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] },
            },
          },
        },
      ]);

      const totalTasks = taskStats?.totalTasks || 0;
      const todoTasks = taskStats?.todoTasks || 0;
      const inProgressTasks = taskStats?.inProgressTasks || 0;
      const reviewTasks = taskStats?.reviewTasks || 0;
      const completedTasks = taskStats?.completedTasks || 0;

      const completionRate =
        totalTasks === 0
          ? 0
          : Math.round(
              (completedTasks /
                totalTasks) *
                100
            );

      return res.status(200).json({
        success: true,

        projectTitle:
          project.title,

        totalMembers:
          project.members.length,

        totalTasks,

        todoTasks,

        inProgressTasks,

        reviewTasks,

        completedTasks,

        completionRate,
      });
    } catch (error) {
      console.error(
        "GET PROJECT DASHBOARD ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to load project dashboard",
      });
    }
  };

/*
===========================================================
GET PROJECT ACTIVITY
===========================================================
*/

export const getProjectActivity =
  async (req, res) => {
    try {
      if (
        !requireAuthenticatedUser(
          req,
          res
        )
      ) {
        return;
      }

      const {
        projectId,
      } = req.params;

      if (
        !isValidObjectId(
          projectId
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid project ID",
        });
      }

      const project =
        await Project.findById(
          projectId
        ).select(
          "members"
        );

      if (!project) {
        return res.status(404).json({
          success: false,
          message:
            "Project not found",
        });
      }

      if (
        !isProjectMember(
          project,
          req.user._id
        )
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You are not a member of this project",
        });
      }

      const activities =
        await Activity.find({
          project: projectId,
        })
          .populate(
            "user",
            "name profilePicture headline"
          )
          .sort({
            createdAt: -1,
          })
          .limit(100);

      return res.status(200).json({
        success: true,
        count:
          activities.length,
        activities,
      });
    } catch (error) {
      console.error(
        "GET PROJECT ACTIVITY ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to load project activity",
      });
    }
  };

/*
===========================================================
GET PROJECT MEMBERS

Only project members can access private membership workflow
information such as pending invitations and join requests.

Emails remain excluded.
===========================================================
*/

export const getProjectMembers =
  async (req, res) => {
    try {
      if (
        !requireAuthenticatedUser(
          req,
          res
        )
      ) {
        return;
      }

      const {
        projectId,
      } = req.params;

      if (
        !isValidObjectId(
          projectId
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid project ID",
        });
      }

      const project =
        await Project.findById(
          projectId
        )
          .populate(
            "members.user",
            "name profilePicture headline"
          )
          .populate(
            "pendingInvites.user",
            "name profilePicture headline"
          )
          .populate(
            "joinRequests",
            "name profilePicture headline"
          );

      if (!project) {
        return res.status(404).json({
          success: false,
          message:
            "Project not found",
        });
      }

      if (
        !isProjectMember(
          project,
          req.user._id
        )
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You are not a member of this project",
        });
      }

      const canManageMembers = ["owner", "admin"].includes(
        req.projectMember?.role
      );

      return res.status(200).json({
        success: true,
        members: project.members,
        pendingInvites: canManageMembers
          ? project.pendingInvites
          : [],
        joinRequests: canManageMembers
          ? project.joinRequests
          : [],
      });
    } catch (error) {
      console.error(
        "GET PROJECT MEMBERS ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to load project members",
      });
    }
  };

/*
===========================================================
CHANGE MEMBER ROLE
===========================================================
*/

export const changeMemberRole =
  async (req, res) => {
    try {
      if (!requireAuthenticatedUser(req, res)) return;

      const { projectId, userId } = req.params;
      const { role } = req.body || {};

      if (!isValidObjectId(projectId) || !isValidObjectId(userId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid project or user ID",
        });
      }

      if (!ALLOWED_MEMBER_ROLES.includes(role)) {
        return res.status(400).json({ success: false, message: "Invalid role" });
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }

      if (!isProjectOwner(project, req.user._id)) {
        return res.status(403).json({
          success: false,
          message: "Only the project owner can change member roles",
        });
      }

      const member = getProjectMember(project, userId);
      if (!member) {
        return res.status(404).json({ success: false, message: "Member not found" });
      }

      if (member.role === "owner") {
        return res.status(400).json({
          success: false,
          message: "Owner role cannot be changed",
        });
      }

      if (member.role === role) {
        return res.status(400).json({
          success: false,
          message: "Member already has this role",
        });
      }

      const update = await Project.updateOne(
        {
          _id: projectId,
          creator: req.user._id,
          members: {
            $elemMatch: {
              user: userId,
              role: member.role,
            },
          },
        },
        { $set: { "members.$.role": role } }
      );

      if (update.modifiedCount !== 1) {
        return res.status(409).json({
          success: false,
          message: "Member role changed; refresh and try again",
        });
      }

      await createActivity({
        project: project._id,
        user: req.user._id,
        type: role === "admin" ? "member_promoted" : "member_demoted",
        message: `${req.user.name} changed a member role from ${member.role} to ${role}`,
      });

      await createNotification({
        recipient: userId,
        sender: req.user._id,
        type: "project_role_updated",
        message: `Your role has been changed to ${role}`,
        relatedProject: project._id,
      });

      return res.status(200).json({
        success: true,
        message: "Member role updated successfully",
      });
    } catch (error) {
      console.error("CHANGE MEMBER ROLE ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to update member role",
      });
    }
  };

export const removeMember =
  async (req, res) => {
    let session;

    try {
      if (!requireAuthenticatedUser(req, res)) return;

      const { projectId, userId } = req.params;
      if (!isValidObjectId(projectId) || !isValidObjectId(userId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid project or user ID",
        });
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }

      if (!isProjectOwner(project, req.user._id)) {
        return res.status(403).json({
          success: false,
          message: "Only the project owner can remove members",
        });
      }

      const member = getProjectMember(project, userId);
      if (!member) {
        return res.status(404).json({ success: false, message: "Member not found" });
      }

      if (member.role === "owner") {
        return res.status(400).json({
          success: false,
          message: "Owner cannot be removed",
        });
      }

      session = await mongoose.startSession();
      let removed = false;

      await session.withTransaction(async () => {
        removed = false;
        const membershipUpdate = await Project.updateOne(
          {
            _id: projectId,
            creator: req.user._id,
            members: {
              $elemMatch: {
                user: userId,
                role: member.role,
              },
            },
          },
          { $pull: { members: { user: userId } } },
          { session }
        );

        if (membershipUpdate.modifiedCount !== 1) {
          return;
        }

        await Task.updateMany(
          { project: projectId, assignedTo: userId },
          { $set: { assignedTo: null } },
          { session }
        );

        removed = true;
      });

      if (!removed) {
        return res.status(409).json({
          success: false,
          message: "Project membership changed; refresh and try again",
        });
      }

      try {
        await removeUserFromProjectRoom(project._id, userId);
      } catch (socketError) {
        console.error("PROJECT ROOM REVOCATION FAILED:", socketError?.message || socketError);
      }

      await createActivity({
        project: project._id,
        user: req.user._id,
        type: "member_removed",
        message: `${req.user.name} removed a member from the project`,
      });

      await createNotification({
        recipient: userId,
        sender: req.user._id,
        type: "connection_removed",
        message: `You have been removed from "${project.title}"`,
        relatedProject: project._id,
      });

      return res.status(200).json({
        success: true,
        message: "Member removed successfully",
      });
    } catch (error) {
      console.error("REMOVE MEMBER ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to remove member",
      });
    } finally {
      if (session) await session.endSession();
    }
  };

export const leaveProject =
  async (req, res) => {
    let session;

    try {
      if (!requireAuthenticatedUser(req, res)) return;

      const { projectId } = req.params;
      if (!isValidObjectId(projectId)) {
        return res.status(400).json({ success: false, message: "Invalid project ID" });
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }

      const userId = getUserId(req);
      const member = getProjectMember(project, userId);

      if (!member) {
        return res.status(404).json({
          success: false,
          message: "You are not a member",
        });
      }

      if (member.role === "owner") {
        return res.status(400).json({
          success: false,
          message: "Transfer ownership before leaving the project",
        });
      }

      session = await mongoose.startSession();
      let left = false;

      await session.withTransaction(async () => {
        left = false;
        const membershipUpdate = await Project.updateOne(
          {
            _id: projectId,
            members: {
              $elemMatch: {
                user: req.user._id,
                role: member.role,
              },
            },
          },
          { $pull: { members: { user: req.user._id } } },
          { session }
        );

        if (membershipUpdate.modifiedCount !== 1) {
          return;
        }

        await Task.updateMany(
          { project: projectId, assignedTo: req.user._id },
          { $set: { assignedTo: null } },
          { session }
        );

        left = true;
      });

      if (!left) {
        return res.status(409).json({
          success: false,
          message: "Project membership changed; refresh and try again",
        });
      }

      try {
        await removeUserFromProjectRoom(project._id, userId);
      } catch (socketError) {
        console.error("PROJECT ROOM REVOCATION FAILED:", socketError?.message || socketError);
      }

      await createActivity({
        project: project._id,
        user: req.user._id,
        type: "member_removed",
        message: `${req.user.name} left the project`,
      });

      return res.status(200).json({
        success: true,
        message: "You left the project successfully",
      });
    } catch (error) {
      console.error("LEAVE PROJECT ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to leave project",
      });
    } finally {
      if (session) await session.endSession();
    }
  };

export const searchDevelopers =
  async (req, res) => {
    try {
      if (
        !requireAuthenticatedUser(
          req,
          res
        )
      ) {
        return;
      }

      const keyword =
        normalizeString(
          req.query.search
        );

      if (
        keyword.length >
        100
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Search query is too long",
        });
      }

      const escapedKeyword =
        escapeRegex(
          keyword
        );

      const users =
        await User.find({
          name: {
            $regex:
              escapedKeyword,
            $options: "i",
          },
          _id: {
            $ne:
              req.user._id,
          },
        })
          .select(
            "name profilePicture headline"
          )
          .sort({
            name: 1,
          })
          .limit(20)
          .lean();

      return res.status(200).json({
        success: true,
        users,
      });
    } catch (error) {
      console.error(
        "SEARCH DEVELOPERS ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to search developers",
      });
    }
  };

/*
===========================================================
CONNECT GITHUB REPOSITORY
===========================================================
*/

export const connectGitHubRepository =
  async (req, res) => {
    try {
      if (
        !requireAuthenticatedUser(
          req,
          res
        )
      ) {
        return;
      }

      const {
        projectId,
      } = req.params;

      const {
        repositoryUrl,
      } = req.body || {};

      if (
        !isValidObjectId(
          projectId
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid project ID",
        });
      }

      const parsedRepository =
        parseGitHubRepositoryUrl(
          repositoryUrl
        );

      if (!parsedRepository) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid GitHub repository URL",
        });
      }

      const project =
        await Project.findById(
          projectId
        );

      if (!project) {
        return res.status(404).json({
          success: false,
          message:
            "Project not found",
        });
      }

      if (
        !isProjectOwner(
          project,
          req.user._id
        )
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only owner can connect repository",
        });
      }

      project.githubRepository = {
        url:
          parsedRepository.url,
        owner:
          parsedRepository.owner,
        repo:
          parsedRepository.repo,
        branch:
          project.githubRepository
            ?.branch ||
          "main",
        connectedAt:
          new Date(),
      };

      await project.save();

      await createActivity({
        project:
          project._id,
        user:
          req.user._id,
        type:
          "github_connected",
        message: `${req.user.name} connected GitHub repository`,
      });

      return res.status(200).json({
        success: true,
        githubRepository:
          project.githubRepository,
      });
    } catch (error) {
      console.error(
        "CONNECT GITHUB REPOSITORY ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to connect GitHub repository",
      });
    }
  };

/*
===========================================================
FETCH GITHUB REPOSITORY DETAILS

Repository metadata is project data, therefore only project
members may access it.
===========================================================
*/

export const getGitHubRepositoryDetails =
  async (req, res) => {
    try {
      if (
        !requireAuthenticatedUser(
          req,
          res
        )
      ) {
        return;
      }

      const {
        projectId,
      } = req.params;

      if (
        !isValidObjectId(
          projectId
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid project ID",
        });
      }

      const project =
        await Project.findById(
          projectId
        ).select(
          "members githubRepository"
        );

      if (!project) {
        return res.status(404).json({
          success: false,
          message:
            "Project not found",
        });
      }

      if (
        !isProjectMember(
          project,
          req.user._id
        )
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You are not a member of this project",
        });
      }

      const repository =
        project.githubRepository;

      if (
        !repository?.owner ||
        !repository?.repo
      ) {
        return res.status(404).json({
          success: false,
          message:
            "Repository not connected",
        });
      }

      const owner = repository.owner;
      const repo = repository.repo.replace(/\.git$/i, "");

      if (!isValidGitHubRepositoryParts(owner, repo)) {
        return res.status(409).json({
          success: false,
          message: "The connected repository metadata is invalid. Reconnect the repository.",
        });
      }

      const githubResponse =
        await axios.get(
          `https://api.github.com/repos/${encodeURIComponent(
            owner
          )}/${encodeURIComponent(
            repo
          )}`,
          {
            timeout: 10000,
            headers: {
              Accept: "application/vnd.github+json",
              "User-Agent": "DevConnect",
              ...(process.env.GITHUB_TOKEN
                ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
                : {}),
            },
          }
        );

      const data =
        githubResponse.data;

      return res.status(200).json({
        success: true,

        repository: {
          stars:
            data.stargazers_count,

          forks:
            data.forks_count,

          issues:
            data.open_issues_count,

          watchers:
            data.subscribers_count,

          language:
            data.language,

          defaultBranch:
            data.default_branch,

          updatedAt:
            data.updated_at,

          htmlUrl:
            data.html_url,
        },
      });
    } catch (error) {
      console.error(
        "GET GITHUB REPOSITORY DETAILS ERROR:",
        error
      );

      /*
        GitHub-specific failures should not expose the
        upstream error body to the client.
      */
      if (
        error?.response?.status ===
        404
      ) {
        return res.status(404).json({
          success: false,
          message:
            "GitHub repository not found",
        });
      }

      if (
        error?.code ===
          "ECONNABORTED" ||
        error?.code ===
          "ETIMEDOUT"
      ) {
        return res.status(504).json({
          success: false,
          message:
            "GitHub request timed out",
        });
      }

      return res.status(502).json({
        success: false,
        message:
          "Unable to fetch GitHub repository details",
      });
    }
  };