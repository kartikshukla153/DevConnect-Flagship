import { createContext, useContext, useEffect, useState } from "react";
import {
  connectProjectSocket,
} from "../socket/projectSocket";
import useAuth from "../hooks/useAuth";

const SocketContext = createContext();

export const SocketProvider = ({ children }) => {
  const { user, token } = useAuth();

  const [onlineUsers, setOnlineUsers] = useState([]);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    if (!user?.id || !token) return;

    const socketInstance = connectProjectSocket(token);

    socketInstance.on("onlineUsers", (users) => {
      setOnlineUsers(users);
    });

    socketInstance.on(
      "newNotification",
      (notification) => {
        setNotifications((prev) => [
          notification,
          ...prev,
        ]);
      }
    );

    return () => {
      socketInstance.off("onlineUsers");
      socketInstance.off("newNotification");

      // Don't disconnect here.
      // ProjectWorkspace also uses the same socket.
    };
  }, [user?.id, token]);

  return (
    <SocketContext.Provider
      value={{
        onlineUsers,
        notifications,
        setNotifications,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () =>
  useContext(SocketContext);