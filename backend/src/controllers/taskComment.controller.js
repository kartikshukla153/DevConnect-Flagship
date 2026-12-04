import TaskComment from "../models/TaskComment.js";
import Task from "../models/Task.js";
import Project from "../models/project.js";
import { emitTaskComment } from "../socket/projectEvents.js";

const sameId = (left, right) =>
  Boolean(left && right && left.toString() === right.toString());

const getProjectMembership = async (projectId, userId) => {
  const project = await Project.findById(projectId).select("members");
  if (!project) return { status: 404, message: "Project not found" };

  const isMember = project.members.some((member) =>
    sameId(member.user, userId)
  );

  if (!isMember) {
    return {
      status: 403,
      message: "You are not a member of this project",
    };
  }

  return { project };
};

const getAuthorizedTask = async (taskId, userId) => {
  const task = await Task.findById(taskId);
  if (!task) return { status: 404, message: "Task not found" };

  const membership = await getProjectMembership(task.project, userId);
  if (membership.status) return membership;

  return { task, project: membership.project };
};

const getAuthorizedComment = async (commentId, userId) => {
  const comment = await TaskComment.findById(commentId);
  if (!comment) return { status: 404, message: "Comment not found" };

  const membership = await getProjectMembership(comment.project, userId);
  if (membership.status) return membership;

  return { comment, project: membership.project };
};

const sendAuthorizationError = (res, authorization) =>
  res.status(authorization.status).json({
    success: false,
    message: authorization.message,
  });

export const getComments = async (req, res) => {
  try {
    const authorization = await getAuthorizedTask(
      req.params.taskId,
      req.user._id
    );
    if (authorization.status) {
      return sendAuthorizationError(res, authorization);
    }

    const comments = await TaskComment.find({
      task: authorization.task._id,
    })
      .populate("author", "name profilePicture")
      .sort({ createdAt: -1, _id: -1 })
      .limit(200);

    // Fetch the newest 200 efficiently, then return them oldest-first
    // so the existing chat-style UI keeps its chronological layout.
    comments.reverse();

    return res.json({ success: true, comments });
  } catch (error) {
    console.error("GET TASK COMMENTS ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load task comments",
    });
  }
};

export const createComment = async (req, res) => {
  try {
    const content = typeof req.body?.content === "string"
      ? req.body.content.trim()
      : "";

    if (!content || content.length > 3000) {
      return res.status(400).json({
        success: false,
        message: "Comment must contain 1 to 3000 characters",
      });
    }

    const authorization = await getAuthorizedTask(
      req.params.taskId,
      req.user._id
    );
    if (authorization.status) {
      return sendAuthorizationError(res, authorization);
    }

    const comment = await TaskComment.create({
      task: authorization.task._id,
      project: authorization.task.project,
      author: req.user._id,
      content,
    });

    const populated = await TaskComment.findById(comment._id)
      .populate("author", "name profilePicture");

    emitTaskComment(authorization.task.project.toString(), populated);

    return res.status(201).json({ success: true, comment: populated });
  } catch (error) {
    console.error("CREATE TASK COMMENT ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to create task comment",
    });
  }
};

export const updateComment = async (req, res) => {
  try {
    const authorization = await getAuthorizedComment(
      req.params.commentId,
      req.user._id
    );
    if (authorization.status) {
      return sendAuthorizationError(res, authorization);
    }

    const { comment } = authorization;
    if (!sameId(comment.author, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: "You can only edit your own comments",
      });
    }

    const content = typeof req.body?.content === "string"
      ? req.body.content.trim()
      : "";
    if (!content || content.length > 3000) {
      return res.status(400).json({
        success: false,
        message: "Comment must contain 1 to 3000 characters",
      });
    }

    comment.content = content;
    comment.edited = true;
    comment.editedAt = new Date();
    await comment.save();

    const populated = await TaskComment.findById(comment._id)
      .populate("author", "name profilePicture");

    return res.json({ success: true, comment: populated });
  } catch (error) {
    console.error("UPDATE TASK COMMENT ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update task comment",
    });
  }
};

export const deleteComment = async (req, res) => {
  try {
    const authorization = await getAuthorizedComment(
      req.params.commentId,
      req.user._id
    );
    if (authorization.status) {
      return sendAuthorizationError(res, authorization);
    }

    const { comment } = authorization;
    if (!sameId(comment.author, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own comments",
      });
    }

    await comment.deleteOne();
    return res.json({ success: true });
  } catch (error) {
    console.error("DELETE TASK COMMENT ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete task comment",
    });
  }
};
