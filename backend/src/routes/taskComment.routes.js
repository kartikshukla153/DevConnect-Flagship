import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import { writeRateLimiter } from "../middleware/rateLimiter.js";

import {
  createComment,
  getComments,
  updateComment,
  deleteComment,
} from "../controllers/taskComment.controller.js";

const router = express.Router();

router.get(
  "/:taskId",
  authMiddleware,
  getComments
);

router.post(
  "/:taskId",
  authMiddleware,
  writeRateLimiter,
  createComment
);

router.put(
  "/:commentId",
  authMiddleware,
  writeRateLimiter,
  updateComment
);

router.delete(
  "/:commentId",
  authMiddleware,
  writeRateLimiter,
  deleteComment
);

export default router;