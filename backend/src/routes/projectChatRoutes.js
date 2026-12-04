import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import { writeRateLimiter } from "../middleware/rateLimiter.js";

import {
  sendProjectMessage,
  getProjectMessages,
} from "../controllers/projectChat.controller.js";

const router = express.Router();

/**
 * SEND PROJECT MESSAGE
 */
router.post(
  "/:projectId",
  authMiddleware,
  writeRateLimiter,
  sendProjectMessage
);

/**
 * GET PROJECT CHAT
 */
router.get(
  "/:projectId",
  authMiddleware,
  getProjectMessages
);

export default router;