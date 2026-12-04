import mongoose from "mongoose";
import Project from "../models/project.js";

const checkProjectRole = (...allowedRoles) => async (req, res, next) => {
  try {
    const projectId = req.params.projectId || req.params.id;

    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(400).json({
        success: false,
        message: "A valid project ID is required",
      });
    }

    if (!req.user?._id) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    const member = project.members.find(
      (item) => item.user?.toString() === req.user._id.toString()
    );

    if (!member) {
      return res.status(403).json({
        success: false,
        message: "You are not a member of this project",
      });
    }

    if (!allowedRoles.includes(member.role)) {
      return res.status(403).json({
        success: false,
        message: "You don't have permission to perform this action",
      });
    }

    req.project = project;
    req.projectMember = member;
    return next();
  } catch (error) {
    console.error("PROJECT ROLE CHECK FAILED:", {
      name: error?.name,
      code: error?.code,
    });
    return res.status(500).json({
      success: false,
      message: "Unable to verify project permissions right now.",
    });
  }
};

export default checkProjectRole;
