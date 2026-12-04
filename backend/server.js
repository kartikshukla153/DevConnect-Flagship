import "dotenv/config";

import http from "http";
import mongoose from "mongoose";

import { validateEnvironment } from "./src/config/env.js";
import app from "./src/app.js";
import connectDB from "./src/config/db.js";
import { initializeSocket } from "./src/socket/socket.js";

validateEnvironment();

const PORT = Number(process.env.PORT) || 5000;
const server = http.createServer(app);

let socketServer = null;
let isShuttingDown = false;

const startServer = async () => {
  try {
    await connectDB();
    socketServer = initializeSocket(server);

    server.listen(PORT, () => {
      console.log(`DevConnect API listening on port ${PORT}`);
    });
  } catch (error) {
    console.error("Backend startup failed:", error?.message || error);
    await mongoose.disconnect().catch(() => {});
    process.exitCode = 1;
  }
};

const shutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`${signal} received. Shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error("Forced shutdown after timeout.");
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  try {
    if (socketServer) {
      // Socket.IO closes active sockets and the underlying HTTP server.
      await new Promise((resolve) => socketServer.close(resolve));
      socketServer = null;
    } else if (server.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }

    await mongoose.disconnect();
    clearTimeout(forceExitTimer);
    console.log("DevConnect shutdown complete.");
    process.exitCode = 0;
  } catch (error) {
    clearTimeout(forceExitTimer);
    console.error("Graceful shutdown failed:", error?.message || error);
    process.exitCode = 1;
  }
};

process.on("uncaughtException", (error) => {
  console.error("UNCAUGHT EXCEPTION:", error);
  process.exit(1);
});

process.on("unhandledRejection", (error) => {
  console.error("UNHANDLED REJECTION:", error);
  process.exit(1);
});

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

startServer();
