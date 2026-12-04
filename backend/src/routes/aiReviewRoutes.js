import express from "express";
import { aiUserRateLimiter } from "../middleware/aiUserRateLimiter.js";

import authMiddleware from "../middleware/authMiddleware.js";
import { reviewCode } from "../controllers/ai/review.controller.js";

const router = express.Router();

router.post(
  "/review",
  authMiddleware,
  aiUserRateLimiter,
  reviewCode
);

export default router;