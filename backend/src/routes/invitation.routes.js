
import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import permission from "../middleware/permissionMiddleware.js";
import { writeRateLimiter } from "../middleware/rateLimiter.js";

import {
  sendInvitation,
  getMyInvitations,
  acceptInvitation,
  rejectInvitation,
  removeMember,
  updateRole,
} from "../controllers/invitation.controller.js";

const router = express.Router();

router.post(
  "/",
  authMiddleware,
  writeRateLimiter,
  permission("owner", "admin"),
  sendInvitation
);

router.get(
  "/my",
  authMiddleware,
  getMyInvitations
);

router.put(
  "/accept/:id",
  authMiddleware,
  writeRateLimiter,
  acceptInvitation
);

router.put(
  "/reject/:id",
  authMiddleware,
  writeRateLimiter,
  rejectInvitation
);

router.put(
  "/role",
  authMiddleware,
  writeRateLimiter,
  permission("owner"),
  updateRole
);

router.delete(
  "/member",
  authMiddleware,
  writeRateLimiter,
  permission("owner"),
  removeMember
);

export default router;
