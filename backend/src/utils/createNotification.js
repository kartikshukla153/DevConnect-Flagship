import Notification from "../models/Notification.js";
import { getIO } from "../socket/socket.js";

const createNotification = async ({
  recipient,
  sender,
  type,
  message,
  relatedPost = null,
  relatedProject = null,
}) => {
  try {
    const notification = await Notification.create({
      recipient,
      sender,
      type,
      message,
      relatedPost,
      relatedProject,
    });

    const populatedNotification = await Notification.findById(notification._id)
      .populate("sender", "name profilePicture")
      .lean();

    try {
      getIO()
        .to(`user:${recipient.toString()}`)
        .emit("newNotification", populatedNotification);
    } catch (socketError) {
      console.error("NOTIFICATION SOCKET DELIVERY FAILED:", {
        name: socketError?.name,
        code: socketError?.code,
      });
    }

    return populatedNotification;
  } catch (error) {
    console.error("NOTIFICATION PERSISTENCE FAILED:", {
      name: error?.name,
      code: error?.code,
    });
    return null;
  }
};

export default createNotification;
