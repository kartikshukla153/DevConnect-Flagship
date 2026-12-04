import mongoose from "mongoose";
import Invitation from "../models/Invitation.js";
import Project from "../models/project.js";
import User from "../models/User.js";
import Activity from "../models/Activity.js";
import Task from "../models/Task.js";
import { removeUserFromProjectRoom } from "../socket/socket.js";
import {
  isManageableMemberRole,
  normalizeInvitationRole,
} from "../utils/invitationSecurity.js";

const isValidObjectId = (value) => mongoose.isValidObjectId(value);

const getSafeErrorMessage = (error) => {
  if (error?.name === "ValidationError" || error?.name === "CastError") {
    return "Invalid request data";
  }
  return "Unable to complete the invitation request";
};

// Activity is an audit side effect, not part of the membership state change.
// A logging outage must not report failure after the primary operation succeeded.
const recordInvitationActivity = async (activity) => {
  try {
    await Activity.create(activity);
  } catch (error) {
    console.error("INVITATION ACTIVITY WRITE FAILED:", {
      name: error?.name,
      code: error?.code,
    });
  }
};

export const sendInvitation = async (req, res) => {
  try {
    const { projectId, receiverId, role } = req.body || {};

    if (!isValidObjectId(projectId) || !isValidObjectId(receiverId)) {
      return res.status(400).json({ success: false, message: "Valid project and receiver IDs are required" });
    }

    const normalizedRole = normalizeInvitationRole(role, req.member?.role);
    if (!normalizedRole) {
      return res.status(400).json({
        success: false,
        message: "Invalid invitation role or insufficient permission to grant admin access",
      });
    }

    if (receiverId.toString() === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: "You cannot invite yourself" });
    }

    const project = req.project || await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    // Ensure the permission middleware authorized this exact project.
    if (project._id.toString() !== projectId.toString()) {
      return res.status(403).json({ success: false, message: "Project access denied" });
    }

    const receiver = await User.findById(receiverId).select("_id name");
    if (!receiver) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (project.members.some((member) => member.user?.toString() === receiverId.toString())) {
      return res.status(409).json({ success: false, message: "User is already a project member" });
    }

    const existingInvitation = await Invitation.findOne({
      project: projectId,
      receiver: receiverId,
      status: "pending",
    }).select("_id").lean();

    if (existingInvitation) {
      return res.status(409).json({ success: false, message: "A pending invitation already exists" });
    }

    const invitation = await Invitation.create({
      project: projectId,
      sender: req.user._id,
      receiver: receiverId,
      role: normalizedRole,
    });

    await recordInvitationActivity({
      project: projectId,
      user: req.user._id,
      type: "member_invited",
      message: `${req.user.name} invited ${receiver.name}`,
    });

    return res.status(201).json({ success: true, invitation });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A pending invitation already exists",
      });
    }

    console.error("SEND INVITATION ERROR:", error);
    return res.status(500).json({ success: false, message: getSafeErrorMessage(error) });
  }
};

export const getMyInvitations = async (req, res) => {
  try {
    const invitations = await Invitation.find({
      receiver: req.user._id,
      status: "pending",
    })
      .populate("project", "title")
      .populate("sender", "name")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return res.json({ success: true, invitations });
  } catch (error) {
    console.error("GET INVITATIONS ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to load invitations" });
  }
};

export const acceptInvitation = async (req, res) => {
  const { id } = req.params || {};

  if (!isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid invitation ID",
    });
  }

  let session;

  try {
    session = await mongoose.startSession();

    let outcome = null;
    let acceptedProjectId = null;

    await session.withTransaction(async () => {
      // withTransaction may retry the callback after a transient conflict.
      outcome = null;
      acceptedProjectId = null;

      const invitation = await Invitation.findOne({
        _id: id,
        receiver: req.user._id,
        status: "pending",
      })
        .session(session)
        .lean();

      if (!invitation) {
        outcome = "not_found";
        return;
      }

      const project = await Project.findById(invitation.project)
        .select("_id creator members")
        .session(session)
        .lean();

      if (!project) {
        outcome = "project_not_found";
        return;
      }

      const alreadyMember = project.members.some(
        (member) => member.user?.toString() === req.user._id.toString()
      );

      if (alreadyMember) {
        outcome = "already_member";
        return;
      }

      // Both state transitions commit or roll back together.
      const invitationUpdate = await Invitation.updateOne(
        {
          _id: id,
          receiver: req.user._id,
          status: "pending",
        },
        { $set: { status: "accepted" } },
        { session }
      );

      if (invitationUpdate.modifiedCount !== 1) {
        outcome = "not_pending";
        return;
      }

      const membershipUpdate = await Project.updateOne(
        {
          _id: project._id,
          "members.user": { $ne: req.user._id },
        },
        {
          $push: {
            members: {
              user: req.user._id,
              role: invitation.role,
            },
          },
        },
        { session }
      );

      if (membershipUpdate.modifiedCount !== 1) {
        const conflict = new Error("Project membership changed during invitation acceptance");
        conflict.code = "INVITATION_MEMBERSHIP_CONFLICT";
        throw conflict;
      }

      acceptedProjectId = project._id;
      outcome = "accepted";
    });

    if (outcome === "not_found") {
      return res.status(404).json({
        success: false,
        message: "Pending invitation not found",
      });
    }

    if (outcome === "project_not_found") {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    if (outcome === "already_member") {
      return res.status(409).json({
        success: false,
        message: "You are already a project member",
      });
    }

    if (outcome !== "accepted") {
      return res.status(409).json({
        success: false,
        message: "Invitation is no longer pending",
      });
    }

    await recordInvitationActivity({
      project: acceptedProjectId,
      user: req.user._id,
      type: "member_joined",
      message: `${req.user.name} joined the project`,
    });

    return res.json({ success: true, message: "Invitation accepted" });
  } catch (error) {
    console.error("ACCEPT INVITATION ERROR:", error);

    if (error?.code === "INVITATION_MEMBERSHIP_CONFLICT") {
      return res.status(409).json({
        success: false,
        message: "Project membership changed; refresh and try again",
      });
    }

    return res.status(500).json({
      success: false,
      message: getSafeErrorMessage(error),
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

export const rejectInvitation = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid invitation ID" });
    }

    const invitation = await Invitation.findOneAndUpdate(
      { _id: id, receiver: req.user._id, status: "pending" },
      { $set: { status: "rejected" } },
      { new: true, runValidators: true }
    );

    if (!invitation) {
      return res.status(404).json({ success: false, message: "Pending invitation not found" });
    }

    return res.json({ success: true, message: "Invitation rejected" });
  } catch (error) {
    console.error("REJECT INVITATION ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to reject invitation" });
  }
};

export const removeMember = async (req, res) => {
  let session;

  try {
    const { projectId, memberId } = req.body || {};
    if (!isValidObjectId(projectId) || !isValidObjectId(memberId)) {
      return res.status(400).json({
        success: false,
        message: "Valid project and member IDs are required",
      });
    }

    const project = req.project || await Project.findById(projectId);
    if (!project || project._id.toString() !== projectId.toString()) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    const target = project.members.find(
      (member) => member.user?.toString() === memberId.toString()
    );

    if (!target) {
      return res.status(404).json({ success: false, message: "Project member not found" });
    }

    if (target.role === "owner" || project.creator?.toString() === memberId.toString()) {
      return res.status(400).json({ success: false, message: "Project owner cannot be removed" });
    }

    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const membershipUpdate = await Project.updateOne(
        {
          _id: projectId,
          creator: { $ne: memberId },
          members: {
            $elemMatch: {
              user: memberId,
              role: { $in: ["admin", "member"] },
            },
          },
        },
        { $pull: { members: { user: memberId } } },
        { session }
      );

      if (membershipUpdate.modifiedCount !== 1) {
        const conflict = new Error("Project membership changed before removal");
        conflict.code = "MEMBER_REMOVAL_CONFLICT";
        throw conflict;
      }

      await Task.updateMany(
        { project: projectId, assignedTo: memberId },
        { $set: { assignedTo: null } },
        { session }
      );
    });

    try {
      await removeUserFromProjectRoom(projectId, memberId);
    } catch (socketError) {
      console.error("PROJECT ROOM REVOCATION FAILED:", {
        name: socketError?.name,
        code: socketError?.code,
      });
    }

    return res.json({ success: true, message: "Project member removed" });
  } catch (error) {
    if (error?.code === "MEMBER_REMOVAL_CONFLICT") {
      return res.status(409).json({
        success: false,
        message: "Project membership changed; refresh and try again",
      });
    }

    console.error("REMOVE PROJECT MEMBER ERROR:", error);
    return res.status(500).json({ success: false, message: getSafeErrorMessage(error) });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

export const updateRole = async (req, res) => {
  try {
    const { projectId, memberId, role } = req.body || {};
    if (!isValidObjectId(projectId) || !isValidObjectId(memberId)) {
      return res.status(400).json({
        success: false,
        message: "Valid project and member IDs are required",
      });
    }

    if (!isManageableMemberRole(role)) {
      return res.status(400).json({ success: false, message: "Role must be admin or member" });
    }

    const project = req.project || await Project.findById(projectId);
    if (!project || project._id.toString() !== projectId.toString()) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    const member = project.members.find(
      (item) => item.user?.toString() === memberId.toString()
    );

    if (!member) {
      return res.status(404).json({ success: false, message: "Project member not found" });
    }

    if (member.role === "owner" || project.creator?.toString() === memberId.toString()) {
      return res.status(400).json({
        success: false,
        message: "Project owner role cannot be changed here",
      });
    }

    if (member.role === role) {
      return res.status(400).json({ success: false, message: "Member already has this role" });
    }

    // Compare-and-set the previous role so a stale request cannot overwrite
    // a newer role change made by another administrator.
    const update = await Project.updateOne(
      {
        _id: projectId,
        creator: req.user._id,
        members: {
          $elemMatch: {
            user: memberId,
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

    return res.json({ success: true, message: "Member role updated" });
  } catch (error) {
    console.error("UPDATE PROJECT ROLE ERROR:", error);
    return res.status(500).json({ success: false, message: getSafeErrorMessage(error) });
  }
};
