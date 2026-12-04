import { io } from "socket.io-client";
import { SOCKET_URL } from "../config/api.js";

let socket = null;

function getSocketUrl() {
  return SOCKET_URL;
}

export const connectSocket = (token) => {
  if (!token) return null;

  if (socket) {
    const existingToken = socket.auth?.token;

    if (
      socket.connected &&
      existingToken === token
    ) {
      return socket;
    }

    socket.disconnect();
    socket = null;
  }

  socket = io(getSocketUrl(), {
    transports: ["websocket"],
    auth: { token },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 10000,
    autoConnect: true,
  });

  return socket;
};

export const getSocket = () => socket;

export const disconnectSocket = () => {
  if (!socket) return;

  socket.disconnect();
  socket = null;
};

export const emitTyping = (senderId, receiverId, conversationId) => {
  socket?.emit("typing", {
    senderId,
    receiverId,
    conversationId,
  });
};

export const emitStopTyping = (
  senderId,
  receiverId,
  conversationId
) => {
  socket?.emit("stopTyping", {
    senderId,
    receiverId,
    conversationId,
  });
};

export const emitMessageRead = (receiverId, conversationId) => {
  socket?.emit("messageRead", {
    receiverId,
    conversationId,
  });
};