
import { Server } from "socket.io";
import mongoose from "mongoose";
import User from "../models/User.js";
import Project from "../models/project.js";
import Conversation from "../models/Conversation.js";
import {
  createPrivateEventPayload,
  getConversationPeerId,
  isProjectMember,
  verifySocketToken,
  registerSocketDisconnect,
} from "./socketSecurity.js";

let io;
const userSocketMap = new Map();
const presenceUpdateQueues = new Map();

const getUserId = (user) => user?._id?.toString();

const allowSocketEvent = (socket, eventName, intervalMs) => {
  const now = Date.now();
  const lastEventAt = socket.data.eventThrottle?.[eventName] || 0;

  if (now - lastEventAt < intervalMs) return false;

  socket.data.eventThrottle ||= Object.create(null);
  socket.data.eventThrottle[eventName] = now;

  return true;
};

/**
 * Serialize presence writes per user.
 * This prevents a delayed online update from overwriting a later offline
 * update when a socket disconnects during connection initialization.
 */
const updateUserPresence = (userId, isOnline) => {
  const previousUpdate =
    presenceUpdateQueues.get(userId) || Promise.resolve();

  const update = previousUpdate
    .catch(() => {})
    .then(() =>
      User.findByIdAndUpdate(userId, {
        isOnline,
        lastSeen: new Date(),
      })
    )
    .catch((error) => {
      console.error("SOCKET PRESENCE UPDATE ERROR:", error);
    });

  presenceUpdateQueues.set(userId, update);

  void update.finally(() => {
    if (presenceUpdateQueues.get(userId) === update) {
      presenceUpdateQueues.delete(userId);
    }
  });

  return update;
};

const getAllowedOrigins = () => {
  const configured = (
    process.env.CORS_ORIGINS ||
    process.env.FRONTEND_URL ||
    "http://localhost:5173"
  )
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);

  return [...new Set(configured)];
};

const getConversationPeer = async (conversationId, userId) => {
  if (!mongoose.isValidObjectId(conversationId)) return null;

  const conversation = await Conversation.findOne({
    _id: conversationId,
    participants: userId,
  })
    .select("participants")
    .lean();

  return getConversationPeerId(conversation, userId);
};

const emitPresence = () => {
  if (!io) return;

  const onlineUsers = [...userSocketMap.keys()];

  io.emit("onlineUsers", onlineUsers);
  io.emit("team_presence_updated", onlineUsers);
};

export const initializeSocket = (server) => {
  const allowedOrigins = getAllowedOrigins();

  io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ""))) {
          return callback(null, true);
        }

        return callback(new Error("Origin not allowed by CORS"));
      },
      methods: ["GET", "POST"],
      credentials: true,
    },
    maxHttpBufferSize: 1e6,
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token || !process.env.JWT_SECRET) {
        return next(new Error("Authentication required"));
      }

      const decoded = verifySocketToken(token, process.env.JWT_SECRET);

      const user = await User.findById(decoded.id)
        .select("name email profilePicture")
        .lean();

      if (!user) {
        return next(new Error("Invalid authentication token"));
      }

      socket.data.user = user;
      return next();
    } catch (error) {
      return next(
        new Error(
          error?.name === "TokenExpiredError"
            ? "Authentication token expired"
            : "Invalid authentication token"
        )
      );
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;
    const userId = getUserId(user);

    if (!userId) {
      socket.disconnect(true);
      return;
    }

    socket.join(`user:${userId}`);

    const sockets = userSocketMap.get(userId) || new Set();
    const wasOffline = sockets.size === 0;

    sockets.add(socket.id);
    userSocketMap.set(userId, sockets);

    // Register cleanup BEFORE starting any asynchronous presence operation.
    registerSocketDisconnect(
      socket,
      userId,
      userSocketMap,
      async () => {
        await updateUserPresence(userId, false);

        // A new socket may have connected while the offline write was queued.
        if (userSocketMap.has(userId)) return;

        io.emit("userOffline", userId);
        emitPresence();
      }
    );

    if (wasOffline) {
      void updateUserPresence(userId, true).then(() => {
        // Do not announce online if this socket disconnected during the write.
        if (userSocketMap.get(userId)?.has(socket.id)) {
          io.emit("userOnline", userId);
        }
      });
    }

    emitPresence();

    socket.on("join_project", async (projectId) => {
      try {
        if (!allowSocketEvent(socket, "join_project", 300)) return;

        if (
          typeof projectId !== "string" ||
          !mongoose.isValidObjectId(projectId)
        ) {
          return;
        }

        const project = await Project.findById(projectId)
          .select("_id members.user")
          .lean();

        if (!isProjectMember(project, userId)) {
          socket.emit("socket:error", {
            message: "Project access denied",
          });
          return;
        }

        const roomId = project._id.toString();

        await socket.join(roomId);

        // Recheck membership after joining to narrow the revocation race.
        const stillMember = await Project.exists({
          _id: roomId,
          "members.user": userId,
        });

        if (!stillMember) {
          await socket.leave(roomId);

          socket.emit("socket:error", {
            message: "Project access revoked",
          });
          return;
        }

        io.to(roomId).emit("team_presence_updated", [
          ...userSocketMap.keys(),
        ]);
      } catch (error) {
        console.error("SOCKET PROJECT JOIN ERROR:", error);
      }
    });

    socket.on("leave_project", (projectId) => {
      if (
        typeof projectId === "string" &&
        mongoose.isValidObjectId(projectId)
      ) {
        socket.leave(projectId);
      }
    });

    socket.on("project_typing", (payload = {}) => {
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return;
      }

      const { projectId } = payload;

      if (
        !allowSocketEvent(socket, "project_typing", 500) ||
        typeof projectId !== "string" ||
        !mongoose.isValidObjectId(projectId) ||
        !socket.rooms.has(projectId)
      ) {
        return;
      }

      socket.to(projectId).emit("project_typing", {
        user: user.name || "A team member",
      });
    });

    socket.on("project_stop_typing", (projectId) => {
      if (
        !allowSocketEvent(socket, "project_stop_typing", 200) ||
        typeof projectId !== "string" ||
        !mongoose.isValidObjectId(projectId) ||
        !socket.rooms.has(projectId)
      ) {
        return;
      }

      socket.to(projectId).emit("project_stop_typing");
    });

    const relayPrivateTyping = async (payload, event) => {
      try {
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          return;
        }

        if (!allowSocketEvent(socket, event, 300)) return;

        const { conversationId } = payload;

        if (!mongoose.isValidObjectId(conversationId)) return;

        const receiverId = await getConversationPeer(conversationId, userId);

        if (!receiverId) return;

        io.to(`user:${receiverId}`).emit(
          event,
          createPrivateEventPayload(userId, conversationId)
        );
      } catch (error) {
        console.error("SOCKET PRIVATE TYPING EVENT FAILED:", {
          event,
          name: error?.name,
          code: error?.code,
        });
      }
    };

    socket.on("typing", (payload) => {
      void relayPrivateTyping(payload, "typing");
    });

    socket.on("stopTyping", (payload) => {
      void relayPrivateTyping(payload, "stopTyping");
    });

    socket.on("messageRead", async (payload = {}) => {
      try {
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          return;
        }

        if (!allowSocketEvent(socket, "messageRead", 150)) return;

        const { conversationId } = payload;

        if (!mongoose.isValidObjectId(conversationId)) return;

        const receiverId = await getConversationPeer(conversationId, userId);

        if (!receiverId) return;

        io.to(`user:${receiverId}`).emit("messageRead", {
          conversationId,
          readerId: userId,
        });
      } catch (error) {
        console.error("SOCKET MESSAGE READ EVENT FAILED:", {
          name: error?.name,
          code: error?.code,
        });
      }
    });
  });

  console.log("Socket.IO initialized with JWT authentication");

  return io;
};

export const emitProjectMemberJoined = (projectId, member) => {
  if (!io || !projectId) return;

  io.to(projectId.toString()).emit("project_member_joined", {
    projectId: projectId.toString(),
    member,
  });
};

/**
 * Immediately revoke project-room access for a user (or every socket).
 * Uses fetchSockets so it also works with a compatible multi-instance
 * Socket.IO adapter instead of relying only on this process's socket map.
 */
export const removeUserFromProjectRoom = async (projectId, userId = null) => {
  if (!io || !projectId) return;

  const roomId = projectId.toString();
  const sockets = await io.in(roomId).fetchSockets();

  await Promise.all(
    sockets
      .filter(
        (socket) =>
          !userId ||
          getUserId(socket.data?.user) === userId.toString()
      )
      .map((socket) => socket.leave(roomId))
  );

  io.to(roomId).emit("team_presence_updated", [...userSocketMap.keys()]);
};

export const getIO = () => {
  if (!io) {
    throw new Error("Socket.IO not initialized");
  }

  return io;
};

// Kept for existing REST emitters. All authenticated sockets also join a user room.
export const getReceiverSocketId = (userId) => {
  const sockets = userSocketMap.get(userId?.toString());

  return sockets?.values().next().value || null;
};

export { io };
