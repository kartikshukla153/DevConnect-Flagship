
import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import checkProjectRole from "../middleware/projectPermissionMiddleware.js";
import { writeRateLimiter } from "../middleware/rateLimiter.js";

import {
  connectRepository,
  getRepository,
  getRepositoryCommits,
  getRepositoryContributors,
  getRepositoryLanguages,
  getRepositoryAnalytics,
} from "../controllers/repositoryController.js";

const router = express.Router();

router.post(
  "/:projectId/connect",
  authMiddleware,
  writeRateLimiter,
  checkProjectRole("owner", "admin"),
  connectRepository
);

router.get(
  "/:projectId",
  authMiddleware,
  checkProjectRole("owner", "admin", "member"),
  getRepository
);

router.get(
  "/:projectId/commits",
  authMiddleware,
  checkProjectRole("owner", "admin", "member"),
  getRepositoryCommits
);

router.get(
  "/:projectId/contributors",
  authMiddleware,
  checkProjectRole("owner", "admin", "member"),
  getRepositoryContributors
);

router.get(
  "/:projectId/languages",
  authMiddleware,
  checkProjectRole("owner", "admin", "member"),
  getRepositoryLanguages
);

router.get(
  "/:projectId/analytics",
  authMiddleware,
  checkProjectRole("owner", "admin", "member"),
  getRepositoryAnalytics
);

export default router;
