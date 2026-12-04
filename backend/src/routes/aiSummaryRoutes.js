import express from "express";
import { aiUserRateLimiter } from "../middleware/aiUserRateLimiter.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { summarizeChat } from "../controllers/ai/chatSummary.controller.js";

const router = express.Router();

// POST /api/ai-summary/chat
router.post(
  "/chat",
  authMiddleware,
  aiUserRateLimiter,
  summarizeChat
);

export default router;