import { API_BASE_URL } from "../config/api.js";
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { getSocket } from "../socket/socket";

const API = `${API_BASE_URL}/notifications`;

export default function useNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  const token = localStorage.getItem("token");

  const fetchNotifications = useCallback(async () => {
    try {
      const [notificationRes, unreadRes] = await Promise.all([
        axios.get(API, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }),
        axios.get(`${API}/unread-count`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }),
      ]);

      setNotifications(
        notificationRes.data.notifications || []
      );

      setUnreadCount(
        unreadRes.data.unreadCount || 0
      );
    } catch (err) {
      console.log(err.response?.data || err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchNotifications();

    const socket = getSocket();

    if (!socket) return;

    const handleNewNotification = (notification) => {
      setNotifications((prev) => [
        notification,
        ...prev,
      ]);

      setUnreadCount((prev) => prev + 1);
    };

    socket.on("newNotification", handleNewNotification);

    return () => {
      socket.off("newNotification", handleNewNotification);
    };
  }, [fetchNotifications]);

  return {
    notifications,
    unreadCount,
    loading,
    refreshNotifications: fetchNotifications,
  };
}