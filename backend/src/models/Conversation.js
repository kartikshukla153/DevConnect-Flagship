import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
  {
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    ],

    // Canonical, order-independent key for a one-to-one conversation.
    // Sparse uniqueness keeps legacy conversations (without this field) valid.
    participantKey: {
      type: String,
      immutable: true,
      select: false,
    },

    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },

    lastMessageText: {
      type: String,
      default: "",
    },

    lastMessageSender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    lastMessageAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

conversationSchema.index(
  { participantKey: 1 },
  {
    unique: true,
    sparse: true,
    name: "uniq_direct_conversation_participant_key",
  }
);

// Supports participant inbox lookups ordered by latest activity.
conversationSchema.index({ participants: 1, lastMessageAt: -1, _id: -1 });

const Conversation = mongoose.model(
  "Conversation",
  conversationSchema
);

export default Conversation;