import express from "express";
import { aiUserRateLimiter } from "../middleware/aiUserRateLimiter.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { fixBug } from "../controllers/ai/bugFix.controller.js";

const router = express.Router();

router.post(
  "/fix",
  authMiddleware,
  aiUserRateLimiter,
  fixBug
);

export default router;