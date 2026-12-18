import express from "express";
import upload, { validateImageUpload } from "../middleware/uploadMiddleware.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { uploadRateLimiter, writeRateLimiter } from "../middleware/rateLimiter.js";

import {
  sendMessage,
  getMessages,
  markConversationAsRead,
  getUnreadCount,
  editMessage,
  deleteMessage,
  reactToMessage,
  searchMessages,
} from "../controllers/messageController.js";

const router = express.Router();

const limitMessageUploads = (req, res, next) => {
  if (req.is("multipart/form-data")) {
    return uploadRateLimiter(req, res, next);
  }
  return next();
};

router.post(
  "/:conversationId",
  authMiddleware,
  writeRateLimiter,
  limitMessageUploads,
  upload.single("attachment"),
  validateImageUpload,
  sendMessage
);

router.get("/search/:conversationId", authMiddleware, searchMessages);
router.get("/:conversationId", authMiddleware, getMessages);

router.put(
  "/read/:conversationId",
  authMiddleware,
  writeRateLimiter,
  markConversationAsRead
);

router.get("/unread/count", authMiddleware, getUnreadCount);

router.put(
  "/edit/:messageId",
  authMiddleware,
  writeRateLimiter,
  editMessage
);

router.delete(
  "/:messageId",
  authMiddleware,
  writeRateLimiter,
  deleteMessage
);

router.put(
  "/reaction/:messageId",
  authMiddleware,
  writeRateLimiter,
  reactToMessage
);

export default router;