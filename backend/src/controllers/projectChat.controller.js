import mongoose from "mongoose";
import Project from "../models/project.js";
import ProjectMessage from "../models/ProjectMessage.js";
import { getIO } from "../socket/socket.js";

const MAX_PROJECT_MESSAGE_LENGTH = 4000;
const PROJECT_CHAT_USER_FIELDS = "name username profilePicture";

const getAuthorizedProject = (projectId, userId) => {
  return Project.findOne({
    _id: projectId,
    $or: [
      { creator: userId },
      { members: { $elemMatch: { user: userId } } },
    ],
  }).select("_id");
};

/** Send a message to a project the authenticated user belongs to. */
export const sendProjectMessage = async (req, res) => {
  try {
    const { projectId } = req.params;
    const message = typeof req.body?.message === "string"
      ? req.body.message.trim()
      : "";

    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(400).json({ success: false, message: "Invalid project ID." });
    }

    if (!message) {
      return res.status(400).json({ success: false, message: "Message is required." });
    }

    if (message.length > MAX_PROJECT_MESSAGE_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Message cannot exceed ${MAX_PROJECT_MESSAGE_LENGTH} characters.`,
      });
    }

    const project = await getAuthorizedProject(projectId, req.user._id);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found or access denied.",
      });
    }

    const newMessage = await ProjectMessage.create({
      project: project._id,
      sender: req.user._id,
      message,
    });

    const populatedMessage = await ProjectMessage.findById(newMessage._id)
      .populate("sender", PROJECT_CHAT_USER_FIELDS);

    try {
      getIO().to(project._id.toString()).emit("new_project_message", populatedMessage);
    } catch (socketError) {
      // A realtime delivery failure must not turn a persisted message into
      // an HTTP failure that encourages clients to submit a duplicate.
      console.error("PROJECT CHAT SOCKET EMISSION FAILED:", {
        name: socketError?.name,
        code: socketError?.code,
      });
    }

    return res.status(201).json({ success: true, message: populatedMessage });
  } catch (error) {
    console.error("SEND PROJECT MESSAGE ERROR:", {
      name: error?.name,
      code: error?.code,
    });

    return res.status(500).json({
      success: false,
      message: "Unable to send project message right now.",
    });
  }
};

/** Return the most recent project messages to an authorized member. */
export const getProjectMessages = async (req, res) => {
  try {
    const { projectId } = req.params;
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 50;

    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(400).json({ success: false, message: "Invalid project ID." });
    }

    const project = await getAuthorizedProject(projectId, req.user._id);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found or access denied.",
      });
    }

    const filter = { project: project._id };
    if (req.query.before !== undefined) {
      if (!mongoose.isValidObjectId(req.query.before)) {
        return res.status(400).json({ success: false, message: "Invalid pagination cursor." });
      }
      const cursor = await ProjectMessage.findOne({
        _id: req.query.before,
        project: project._id,
      }).select("createdAt _id").lean();
      if (!cursor) {
        return res.status(400).json({ success: false, message: "Invalid pagination cursor." });
      }
      filter.$or = [
        { createdAt: { $lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, _id: { $lt: cursor._id } },
      ];
    }

    const rows = await ProjectMessage.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .populate("sender", PROJECT_CHAT_USER_FIELDS)
      .lean();

    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const nextCursor = hasMore ? page[page.length - 1]?._id?.toString() || null : null;
    page.reverse();

    return res.status(200).json({
      success: true,
      count: page.length,
      messages: page,
      hasMore,
      nextCursor,
    });
  } catch (error) {
    console.error("GET PROJECT MESSAGES ERROR:", {
      name: error?.name,
      code: error?.code,
    });

    return res.status(500).json({
      success: false,
      message: "Unable to load project messages right now.",
    });
  }
};
