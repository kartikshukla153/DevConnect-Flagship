
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

/** Verify the socket bearer token and require a valid MongoDB user id. */
export const verifySocketToken = (token, secret) => {
  if (!token || !secret) {
    throw new Error("Authentication required");
  }

  const decoded = jwt.verify(token, secret);
  if (!decoded?.id || !mongoose.isValidObjectId(decoded.id)) {
    throw new Error("Invalid authentication token");
  }

  return decoded;
};

const toId = (value) => {
  if (!value) return null;
  if (typeof value === "object" && value._id) return value._id.toString();
  return value.toString();
};

/** A project room is available only to a user listed as a project member. */
export const isProjectMember = (project, userId) => {
  const normalizedUserId = toId(userId);
  if (!project || !normalizedUserId || !Array.isArray(project.members)) {
    return false;
  }

  return project.members.some(
    (member) => toId(member?.user) === normalizedUserId
  );
};

/** Return the other participant only when the requester belongs to a direct conversation. */
export const getConversationPeerId = (conversation, userId) => {
  const normalizedUserId = toId(userId);
  const participants = conversation?.participants;

  if (
    !normalizedUserId ||
    !Array.isArray(participants) ||
    participants.length !== 2
  ) {
    return null;
  }

  const participantIds = participants.map(toId);
  if (!participantIds.includes(normalizedUserId)) return null;

  return (
    participantIds.find((participantId) => participantId !== normalizedUserId) ||
    null
  );
};

/** Build private event payloads using the authenticated socket identity. */
export const createPrivateEventPayload = (senderId, conversationId) => ({
  senderId: toId(senderId),
  conversationId: toId(conversationId),
});

/**
 * Register disconnect cleanup immediately after tracking a socket.
 * The callback runs only when the user's final active socket disconnects.
 */
export const registerSocketDisconnect = (
  socket,
  userId,
  socketMap,
  onLastSocketDisconnect
) => {
  socket.on("disconnect", async () => {
    const activeSockets = socketMap.get(userId);
    if (!activeSockets) return;

    activeSockets.delete(socket.id);

    if (activeSockets.size > 0) return;

    socketMap.delete(userId);
    await onLastSocketDisconnect();
  });
};
