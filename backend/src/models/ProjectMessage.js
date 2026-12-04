import mongoose from "mongoose";

const projectMessageSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },

    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// Supports bounded, stable chronological pagination per project.
projectMessageSchema.index({ project: 1, createdAt: -1, _id: -1 });

const ProjectMessage = mongoose.model(
  "ProjectMessage",
  projectMessageSchema
);

export default ProjectMessage;