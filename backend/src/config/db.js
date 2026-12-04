import mongoose from "mongoose";
import Conversation from "../models/Conversation.js";
import AiUsageBucket from "../models/AiUsageBucket.js";
import Profile from "../models/profile.js";
import Invitation from "../models/Invitation.js";

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);

    // Refuse startup rather than silently discard existing invitations if
    // legacy data contains duplicate pending invitations. Resolve the
    // reported project/recipient pairs, then restart to build the unique index.
    const duplicatePendingInvitations = await Invitation.aggregate([
      { $match: { status: "pending" } },
      {
        $group: {
          _id: { project: "$project", receiver: "$receiver" },
          count: { $sum: 1 },
        },
      },
      { $match: { count: { $gt: 1 } } },
      { $limit: 1 },
    ]);

    if (duplicatePendingInvitations.length) {
      throw new Error(
        "Duplicate pending invitations exist. Resolve duplicate project/recipient invitations before starting the API."
      );
    }

    // Create critical uniqueness and TTL indexes before serving traffic.
    await Promise.all([
      Conversation.createIndexes(),
      AiUsageBucket.createIndexes(),
      Profile.createIndexes(),
      Invitation.createIndexes(),
    ]);

    console.log(`MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error("DB Connection Failed:", error?.message || error);
    throw error;
  }
};

export default connectDB;
