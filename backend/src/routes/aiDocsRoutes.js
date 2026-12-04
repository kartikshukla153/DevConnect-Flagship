import express from "express";
import { aiUserRateLimiter } from "../middleware/aiUserRateLimiter.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { generateDocs } from "../controllers/ai/generateDocs.controller.js";

const router = express.Router();

router.post(
  "/generate",
  authMiddleware,
  aiUserRateLimiter,
  generateDocs
);

export default router;