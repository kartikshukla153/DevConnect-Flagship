import { getIO } from "./socket.js";

const emitToProject = (projectId, event, payload) => {
  try {
    getIO().to(String(projectId)).emit(event, payload);
  } catch (error) {
    // Database mutations are the source of truth. A transient realtime
    // failure must not make a committed REST mutation appear unsuccessful.
    console.error("PROJECT REALTIME DELIVERY FAILED:", {
      event,
      name: error?.name,
      code: error?.code,
    });
  }
};

export function emitTaskCreated(projectId, task) {
  emitToProject(projectId, "task_created", task);
  emitToProject(projectId, "activity_added", {
    type: "task_created",
    message: `${task.createdBy?.name || "Someone"} created "${task.title}"`,
    createdAt: new Date(),
  });
}

export function emitTaskUpdated(projectId, task) {
  emitToProject(projectId, "task_updated", task);
  emitToProject(projectId, "activity_added", {
    type: "task_updated",
    message: `${task.title} moved to ${task.status}`,
    createdAt: new Date(),
  });
}

export function emitTaskDeleted(projectId, taskId) {
  emitToProject(projectId, "task_deleted", { taskId });
  emitToProject(projectId, "activity_added", {
    type: "task_deleted",
    message: "Task deleted",
    createdAt: new Date(),
  });
}

export function emitTaskComment(projectId, comment) {
  emitToProject(projectId, "task_comment_added", comment);
  emitToProject(projectId, "activity_added", {
    type: "task_comment",
    message: `${comment.author?.name || "Someone"} commented on a task`,
    createdAt: new Date(),
    comment,
  });
}

export function emitProjectChat(projectId, message) {
  emitToProject(projectId, "project_chat", message);
}

export function emitProjectActivity(projectId, activity) {
  emitToProject(projectId, "activity_added", activity);
}

export function emitTeamUpdated(projectId) {
  emitToProject(projectId, "team_updated");
}

export function emitPresenceUpdate(projectId, users) {
  emitToProject(projectId, "team_presence_updated", users);
}
