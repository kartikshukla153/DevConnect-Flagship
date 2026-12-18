
import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import checkProjectRole from "../middleware/projectPermissionMiddleware.js";
import { writeRateLimiter } from "../middleware/rateLimiter.js";

import {
  createTask,
  getProjectTasks,
  assignTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
  getSingleTask,
  reviewTaskSubmission,
  submitTask,
} from "../controllers/task.controller.js";

const router = express.Router();

/**
 * CREATE TASK
 */
router.post(
  "/",
  authMiddleware,
  writeRateLimiter,
  createTask
);

/**
 * GET PROJECT TASKS
 */
router.get(
  "/project/:projectId",
  authMiddleware,
  checkProjectRole("owner", "admin", "member"),
  getProjectTasks
);

/**
 * GET SINGLE TASK
 */
router.get(
  "/:taskId",
  authMiddleware,
  getSingleTask
);

/**
 * UPDATE TASK
 */
router.put(
  "/:taskId",
  authMiddleware,
  writeRateLimiter,
  updateTask
);

/**
 * SUBMIT TASK
 */
router.post(
  "/submit/:taskId",
  authMiddleware,
  writeRateLimiter,
  submitTask
);

/**
 * REVIEW TASK SUBMISSION
 */
router.put(
  "/review/:taskId",
  authMiddleware,
  writeRateLimiter,
  reviewTaskSubmission
);

/**
 * ASSIGN TASK
 */
router.put(
  "/assign/:taskId",
  authMiddleware,
  writeRateLimiter,
  assignTask
);

/**
 * UPDATE TASK STATUS
 */
router.put(
  "/status/:taskId",
  authMiddleware,
  writeRateLimiter,
  updateTaskStatus
);

/**
 * DELETE TASK
 */
router.delete(
  "/:taskId",
  authMiddleware,
  writeRateLimiter,
  deleteTask
);

export default router;
