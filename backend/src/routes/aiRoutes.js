import express from "express";
import { aiUserRateLimiter } from "../middleware/aiUserRateLimiter.js";

import authMiddleware from "../middleware/authMiddleware.js";

import { generateRoadmap } from "../controllers/ai/generateRoadmap.controller.js";
import { getWorkspace } from "../controllers/ai/getWorkspace.controller.js";
import { chatWithProject } from "../controllers/ai/chat.controller.js";

const router = express.Router();

router.post(
  "/generate-roadmap",
  authMiddleware,
  aiUserRateLimiter,
  generateRoadmap
);

router.get(
  "/workspace/:projectId",
  authMiddleware,
  getWorkspace
);

router.post(
  "/chat",
  authMiddleware,
  aiUserRateLimiter,
  chatWithProject
);

export default router;