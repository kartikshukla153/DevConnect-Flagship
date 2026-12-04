import { createContext, useCallback, useEffect, useState } from "react";
import { jwtDecode } from "jwt-decode";
import { disconnectSocket } from "../socket/socket";

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    disconnectSocket();
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setToken(null);
    setUser(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    setLoading(true);

    if (!token) {
      disconnectSocket();
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      setUser(null);
      setLoading(false);
      return;
    }

    localStorage.setItem("token", token);

    try {
      const decoded = jwtDecode(token);
      const expiresAt = Number(decoded?.exp) * 1000;

      if (
        !decoded?.id ||
        !Number.isFinite(expiresAt) ||
        expiresAt <= Date.now()
      ) {
        logout();
        return;
      }

      setUser(decoded);
      const expiryTimer = window.setTimeout(
        logout,
        expiresAt - Date.now()
      );
      setLoading(false);
      return () => window.clearTimeout(expiryTimer);
    } catch {
      logout();
    }
  }, [token, logout]);

  const login = (jwt) => {
    setLoading(true);
    setUser(null);
    setToken(jwt);
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        setUser,
        login,
        logout,
        loading,
        isAuthenticated: Boolean(token && user),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
