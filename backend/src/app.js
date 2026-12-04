  import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import aiDocsRoutes from "./routes/aiDocsRoutes.js";

import authRoutes from "./routes/auth.js";
import postRoutes from "./routes/Post.js";
import profileRoutes from "./routes/profileRoutes.js";
import projectRoutes from "./routes/projectRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import connectionRoutes from "./routes/connectionRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";
import conversationRoutes from "./routes/conversationRoutes.js";
import searchRoutes from "./routes/searchRoutes.js";
import aiChatRoutes from "./routes/aiChatRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import projectChatRoutes from "./routes/projectChatRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import aiReviewRoutes from "./routes/aiReviewRoutes.js";
import aiCodeRoutes from "./routes/aiCodeRoutes.js";
import aiBugRoutes from "./routes/aiBugRoutes.js";
import aiSummaryRoutes from "./routes/aiSummaryRoutes.js";
import invitationRoutes from "./routes/invitation.routes.js";
import activityRoutes from "./routes/activityRoutes.js";
import taskCommentRoutes from "./routes/taskComment.routes.js";
import repositoryRoutes from "./routes/repositoryRoutes.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";
import { generalRateLimiter } from "./middleware/rateLimiter.js";
import { securityHeaders } from "./middleware/securityHeaders.js";



const app = express();

app.disable("x-powered-by");

// Configure this only when the application is behind a known reverse proxy.
// For a single trusted proxy hop, set TRUST_PROXY=1 in the deployment environment.
const trustProxySetting = process.env.TRUST_PROXY;
if (trustProxySetting) {
  const hopCount = Number(trustProxySetting);
  app.set(
    "trust proxy",
    Number.isInteger(hopCount) && hopCount >= 0
      ? hopCount
      : trustProxySetting.split(",").map((value) => value.trim()).filter(Boolean)
  );
}

app.use(securityHeaders);

// Liveness means the process is running. Readiness additionally requires
// an active MongoDB connection before the instance receives application traffic.
app.get("/health/live", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/health/ready", (req, res) => {
  const ready = mongoose.connection.readyState === 1;

  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    database: ready ? "connected" : "disconnected",
  });
});

// ==========================================
// ES MODULE __dirname
// ==========================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// =========================
// MIDDLEWARE
// =========================

const allowedOrigins = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ""))) {
      return callback(null, true);
    }
    const error = new Error("Origin not allowed by CORS");
    error.statusCode = 403;
    return callback(error);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
}));

app.use(express.json({ limit: "1mb" }));
app.use("/api", generalRateLimiter);

app.use("/api/ai-docs", aiDocsRoutes);
app.use("/api/ai-code", aiCodeRoutes);
app.use("/api/ai-chat", aiChatRoutes);
app.use("/api/ai", aiReviewRoutes);
app.use("/api/ai-bug", aiBugRoutes);
app.use("/api/ai-summary", aiSummaryRoutes);
app.use(
  "/api/task-comments",
  taskCommentRoutes
);
app.use("/api/activity", activityRoutes);
app.use(
  "/api/invitations",
  invitationRoutes
);
app.use("/api/repository", repositoryRoutes);
// ==========================================
// STATIC FILES
// ==========================================

app.use(
  "/uploads",
  express.static(
    path.join(__dirname, "../uploads")
  )
);

// =========================
// ROUTES
// =========================

app.use("/api/auth", authRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/connections", connectionRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/project-chat", projectChatRoutes);
app.use("/api/ai", aiRoutes);
// =========================
// HEALTH CHECK
// =========================

app.get("/", (req, res) => {
  res.send("DevConnect API running...");
});
app.use(notFound);
app.use(errorHandler);

export default app;