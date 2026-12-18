import express from "express";

import {
  createOrUpdateProfile,
  getMyProfile,
  getUserProfile,
  getAllProfiles,
  searchProfilesBySkill,
  addExperience,
  deleteExperience,
} from "../controllers/profileController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import { writeRateLimiter } from "../middleware/rateLimiter.js";

const router = express.Router();

router.post(
  "/",
  authMiddleware,
  writeRateLimiter,
  createOrUpdateProfile
);

router.post(
  "/experience",
  authMiddleware,
  writeRateLimiter,
  addExperience
);

router.delete(
  "/experience/:expId",
  authMiddleware,
  writeRateLimiter,
  deleteExperience
);

router.get("/me", authMiddleware, getMyProfile);

// Keep these BEFORE /:userId.
router.get("/search/skills", searchProfilesBySkill);
router.get("/", getAllProfiles);

router.get("/:userId", getUserProfile);

export default router;