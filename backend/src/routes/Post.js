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
import { uploadRateLimiter, writeRateLimiter } from "../middleware/rateLimiter.js";
import upload, { validateImageUpload } from "../middleware/uploadMiddleware.js";

const router = express.Router();

/*
 * ============================================================
 * CREATE POST
 *
 * multipart/form-data
 * content -> text
 * image   -> optional image
 * ============================================================
 */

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

/*
 * ============================================================
 * GET POSTS
 * ============================================================
 */

router.get(
  "/",
  authMiddleware,
  getPosts
);

/*
 * ============================================================
 * LIKE / UNLIKE
 * ============================================================
 */

router.put(
  "/like/:id",
  authMiddleware,
  likePost
);

router.put(
  "/unlike/:id",
  authMiddleware,
  unlikePost
);

/*
 * ============================================================
 * COMMENTS
 * ============================================================
 */

router.post(
  "/comment/:id",
  authMiddleware,
  addComment
);

router.delete(
  "/comment/:postId/:commentId",
  authMiddleware,
  deleteComment
);

/*
 * ============================================================
 * DELETE POST
 * ============================================================
 */

router.delete(
  "/:id",
  authMiddleware,
  deletePost
);

export default router;