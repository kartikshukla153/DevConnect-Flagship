import express from "express";

import {
  createPost,
  getPosts,
  likePost,
  unlikePost,
  addComment,
  deleteComment,
  deletePost,
} from "../controllers/postController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import {
  uploadRateLimiter,
  writeRateLimiter,
} from "../middleware/rateLimiter.js";
import upload, { validateImageUpload } from "../middleware/uploadMiddleware.js";

const router = express.Router();

const limitPostUploads = (req, res, next) => {
  if (req.is("multipart/form-data")) {
    return uploadRateLimiter(req, res, next);
  }
  return next();
};

router.post(
  "/",
  authMiddleware,
  writeRateLimiter,
  limitPostUploads,
  upload.single("image"),
  validateImageUpload,
  createPost
);

router.get("/", authMiddleware, getPosts);

router.put(
  "/like/:id",
  authMiddleware,
  writeRateLimiter,
  likePost
);

router.put(
  "/unlike/:id",
  authMiddleware,
  writeRateLimiter,
  unlikePost
);

router.post(
  "/comment/:id",
  authMiddleware,
  writeRateLimiter,
  addComment
);

router.delete(
  "/comment/:postId/:commentId",
  authMiddleware,
  writeRateLimiter,
  deleteComment
);

router.delete(
  "/:id",
  authMiddleware,
  writeRateLimiter,
  deletePost
);

export default router;