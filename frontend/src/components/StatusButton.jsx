import { API_BASE_URL } from "../config/api.js";
import { useCallback, useEffect, useState } from "react";
import axios from "axios";

function StatusButton({ userId }) {
  const [status, setStatus] = useState("loading");

  const token = localStorage.getItem("token");

  const fetchStatus = useCallback(async () => {
    try {
      const res = await axios.get(
        `${API_BASE_URL}/connections/status/${userId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setStatus(res.data.status);
    } catch (err) {
      console.log(err.response?.data || err.message);
    }
  }, [token, userId]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const sendRequest = async () => {
    try {
      await axios.post(
        `${API_BASE_URL}/connections/request/${userId}`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setStatus("pending");
    } catch (err) {
      console.log(err.response?.data || err.message);
    }
  };

  if (status === "loading") {
    return (
      <button className="px-4 py-2 bg-gray-600 rounded-lg">
        ...
      </button>
    );
  }

  if (status === "self") {
    return (
      <button className="px-4 py-2 bg-gray-600 rounded-lg">
        You
      </button>
    );
  }

  if (status === "none") {
    return (
      <button
        onClick={sendRequest}
        className="px-4 py-2 bg-cyan-500 rounded-lg text-black font-semibold"
      >
        Connect
      </button>
    );
  }

  if (status === "pending") {
    return (
      <button className="px-4 py-2 bg-yellow-500 rounded-lg text-black">
        Pending
      </button>
    );
  }

  if (status === "connected") {
    return (
      <button className="px-4 py-2 bg-green-600 rounded-lg">
        Connected
      </button>
    );
  }

  if (status === "received") {
    return (
      <button className="px-4 py-2 bg-blue-600 rounded-lg">
        Accept
      </button>
    );
  }

  return null;
}

export default StatusButton;