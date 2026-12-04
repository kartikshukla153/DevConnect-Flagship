import express from "express";
import { aiUserRateLimiter } from "../middleware/aiUserRateLimiter.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { generateCode } from "../controllers/ai/generateCode.controller.js";

const router = express.Router();

router.post(
  "/generate",
  authMiddleware,
  aiUserRateLimiter,
  generateCode
);

export default router;