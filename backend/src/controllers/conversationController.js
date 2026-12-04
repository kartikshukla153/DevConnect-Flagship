import mongoose from "mongoose";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import User from "../models/User.js";
import { createConversationKey } from "../utils/conversationKey.js";

const userFields =
  "name username profilePicture isOnline lastSeen";

export const createOrGetConversation = async (req, res) => {
  try {
    const currentUser = req.user._id;
    const otherUser = req.params.userId;

    if (!mongoose.isValidObjectId(otherUser)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user id",
      });
    }

    if (currentUser.toString() === otherUser.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot start a conversation with yourself",
      });
    }

    const recipientExists = await User.exists({ _id: otherUser });
    if (!recipientExists) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const participantKey = createConversationKey(currentUser, otherUser);
    const populateConversation = (query) => query
      .populate("participants", userFields)
      .populate("lastMessage");

    // Match exactly two participants so a group conversation can never be
    // mistaken for a direct conversation.
    let conversation = await populateConversation(
      Conversation.findOne({ participantKey })
    );

    // Compatibility fallback for conversations created before the canonical
    // participant key was introduced.
    if (!conversation) {
      conversation = await populateConversation(
        Conversation.findOne({
          participants: { $all: [currentUser, otherUser], $size: 2 },
        })
      );
    }

    let created = false;

    if (!conversation) {
      try {
        const inserted = await Conversation.create({
          participants: [currentUser, otherUser],
          participantKey,
        });
        created = true;
        conversation = await populateConversation(
          Conversation.findById(inserted._id)
        );
      } catch (error) {
        // Two requests can both observe no conversation. The unique index
        // makes the insert atomic; the loser reads the winner's document.
        if (error?.code !== 11000) throw error;
        conversation = await populateConversation(
          Conversation.findOne({ participantKey })
        );
        if (!conversation) throw error;
      }
    }

    if (!conversation) {
      throw new Error("Conversation could not be created or retrieved");
    }

    const unreadCount = await Message.countDocuments({
      conversation: conversation._id,
      sender: { $ne: currentUser },
      readBy: { $ne: currentUser },
      deleted: false,
    });

    const conversationData = conversation.toObject();
    conversationData.unreadCount = unreadCount;

    return res.status(created ? 201 : 200).json({
      success: true,
      conversation: conversationData,
    });
  } catch (error) {
   console.error("GET MY CONVERSATIONS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create or retrieve conversation",
    });
  }
};

export const getMyConversations = async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const conversations = await Conversation.find({
      participants: currentUserId,
    })
      .populate("participants", userFields)
      .populate("lastMessage")
      .sort({ lastMessageAt: -1, updatedAt: -1, _id: -1 })
      .limit(100)
      .lean();

    const conversationIds = conversations.map((conversation) => conversation._id);
    const unreadRows = conversationIds.length
      ? await Message.aggregate([
          {
            $match: {
              conversation: { $in: conversationIds },
              sender: { $ne: currentUserId },
              readBy: { $ne: currentUserId },
              deleted: false,
            },
          },
          {
            $group: {
              _id: "$conversation",
              unreadCount: { $sum: 1 },
            },
          },
        ])
      : [];

    const unreadByConversation = new Map(
      unreadRows.map((row) => [String(row._id), row.unreadCount])
    );

    const conversationsWithUnread = conversations.map((conversation) => ({
      ...conversation,
      unreadCount: unreadByConversation.get(String(conversation._id)) || 0,
    }));

    return res.status(200).json({
      success: true,
      conversations: conversationsWithUnread,
      hasMore: conversations.length === 100,
    });
  } catch (error) {
console.error("GET MY CONVERSATIONS ERROR:", {
  name: error?.name,
  code: error?.code,
});

    return res.status(500).json({
      success: false,
      message: "Unable to load conversations right now.",
    });
  }
};

export const getConversation = async (
  req,
  res
) => {
  try {
    const currentUserId = req.user._id;
    if (!mongoose.isValidObjectId(req.params.conversationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    const conversation =
      await Conversation.findById(
        req.params.conversationId
      )
        .populate(
          "participants",
          userFields
        )
        .populate("lastMessage");

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const isParticipant =
      conversation.participants.some(
        (user) =>
          String(user._id) ===
          String(currentUserId)
      );

    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message:
          "You are not a participant in this conversation",
      });
    }

    const unreadCount =
      await Message.countDocuments({
        conversation: conversation._id,
        sender: {
          $ne: currentUserId,
        },
        readBy: {
          $ne: currentUserId,
        },
        deleted: false,
      });

    const conversationData =
      conversation.toObject();

    conversationData.unreadCount =
      unreadCount;

    return res.status(200).json({
      success: true,
      conversation:
        conversationData,
    });
  } catch (error) {
    console.error(
      "GET CONVERSATION ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Unable to load conversation details right now.",
    });
  }
};

export const getSuggestedDevelopers =
  async (req, res) => {
    try {
      const myId = req.user._id;
      const conversationParticipantIds = await Conversation.distinct(
        "participants",
        { participants: myId }
      );

      const excludedIds = [
        ...conversationParticipantIds,
        myId,
      ];

      const developers = await User.find({
        _id: { $nin: excludedIds },
      })
        .select("name profilePicture isOnline lastSeen")
        .sort({ createdAt: -1, _id: -1 })
        .limit(20)
        .lean();

      return res.status(200).json({
        success: true,
        developers,
      });
    } catch (error) {
      console.error("GET SUGGESTED DEVELOPERS ERROR:", {
        name: error?.name,
        code: error?.code,
      });

      return res.status(500).json({
        success: false,
        message: "Unable to load suggested developers right now.",
      });
    }
  };