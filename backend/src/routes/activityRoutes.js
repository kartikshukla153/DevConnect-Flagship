import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { getProjectActivity } from "../controllers/activity.controller.js";
import checkProjectRole from "../middleware/projectPermissionMiddleware.js";

const router = express.Router();

router.get(
  "/:projectId",
  authMiddleware,
  checkProjectRole("owner", "admin", "member"),
  getProjectActivity
);

export default router;