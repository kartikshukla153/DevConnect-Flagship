import { API_BASE_URL } from "../../config/api.js";
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Bell } from "lucide-react";
import { getSocket } from "../../socket/socket";

function NotificationBell() {
  const [unreadCount, setUnreadCount] = useState(0);
  const token = localStorage.getItem("token");

  const fetchUnreadCount = useCallback(async () => {
    if (!token) return;

    try {
      const res = await axios.get(
        `${API_BASE_URL}/notifications/unread-count`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setUnreadCount(res.data.unreadCount);
    } catch (err) {
      console.log(err.response?.data || err.message);
    }
  }, [token]);

  useEffect(() => {
    fetchUnreadCount();

    const socket = getSocket();
    if (!socket) return;

    const handleNewNotification = () => {
      setUnreadCount((prev) => prev + 1);
    };

    socket.on("newNotification", handleNewNotification);

    return () => {
      socket.off("newNotification", handleNewNotification);
    };
  }, [fetchUnreadCount]);

  return (
    <div className="relative">
      <Bell
        size={24}
        className="hover:text-cyan-400 transition"
      />

      {unreadCount > 0 && (
        <div className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[11px] font-bold">
          {unreadCount}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
