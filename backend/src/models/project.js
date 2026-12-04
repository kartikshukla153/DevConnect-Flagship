import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    creator: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
    },

    overview: {
      type: String,
      default: "",
    },

    techStack: [
      {
        type: String,
      },
    ],

    estimatedWeeks: {
      type: Number,
      default: 0,
    },

    difficulty: {
      type: String,
      default: "",
    },

    aiGenerated: {
      type: Boolean,
      default: false,
    },

    aiDocumentation: {
      readme: { type: String, default: "" },
      architecture: { type: String, default: "" },
      database: { type: String, default: "" },
      api: { type: String, default: "" },
      generatedAt: { type: Date, default: null },
    },

    rolesNeeded: [
      {
        type: String,
      },
    ],

    status: {
      type: String,
      enum: ["open", "closed", "in-progress"],
      default: "open",
    },

    // =====================================
    // Legacy fields
    // =====================================

    githubRepo: {
      type: String,
      default: "",
    },

    liveLink: {
      type: String,
      default: "",
    },

    // =====================================
    // GitHub Repository Integration
    // =====================================

    githubRepository: {
      url: {
        type: String,
        default: "",
      },

      owner: {
        type: String,
        default: "",
      },

      repo: {
        type: String,
        default: "",
      },

      branch: {
        type: String,
        default: "main",
      },

      connectedAt: {
        type: Date,
      },
    },

    members: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },

        role: {
          type: String,
          enum: ["owner", "admin", "member"],
          default: "member",
        },

        joinedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    pendingInvites: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },

        invitedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    joinRequests: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
  },
  {
    timestamps: true,
  }
);
// Supports public discovery, owner dashboards and membership authorization.
projectSchema.index({ title: "text", description: "text", overview: "text", techStack: "text" });
projectSchema.index({ status: 1, createdAt: -1, _id: -1 });
projectSchema.index({ createdAt: -1, _id: -1 });
projectSchema.index({ creator: 1, createdAt: -1 });
projectSchema.index({ "members.user": 1 });

const Project =
  mongoose.models.Project ||
  mongoose.model("Project", projectSchema);

export default Project;