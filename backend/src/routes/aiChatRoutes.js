import express from "express";
import { aiUserRateLimiter } from "../middleware/aiUserRateLimiter.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { chatWithProject } from "../controllers/ai/chat.controller.js";

const router = express.Router();

router.post(
  "/",
  authMiddleware,
  aiUserRateLimiter,
  chatWithProject
);

export default router;