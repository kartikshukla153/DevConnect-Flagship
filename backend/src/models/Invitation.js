import mongoose from "mongoose";

const invitationSchema = new mongoose.Schema(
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

    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    role: {
      type: String,
      enum: ["admin", "member"],
      default: "member",
    },

    status: {
      type: String,
      enum: ["pending", "accepted", "rejected"],
      default: "pending",
    },
  },
  {
    timestamps: true,
    // The unique partial index is created explicitly after the startup
    // duplicate-data check in config/db.js.
    autoIndex: false,
  }
);

// Supports receiver inboxes.
invitationSchema.index({ receiver: 1, status: 1, createdAt: -1 });

// At most one pending invitation may exist for a project/recipient pair.
// Historical accepted/rejected invitations remain available.
invitationSchema.index(
  { project: 1, receiver: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "pending" },
    name: "uniq_pending_invitation_per_project_recipient",
  }
);

const Invitation = mongoose.model(
  "Invitation",
  invitationSchema
);

export default Invitation;