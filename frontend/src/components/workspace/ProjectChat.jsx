import { API_BASE_URL } from "../../config/api.js";
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { Send, Loader2 } from "lucide-react";
import { getProjectSocket } from "../../socket/projectSocket";

const API = `${API_BASE_URL}/project-chat`;

function ProjectChat({ projectId }) {
  const token = localStorage.getItem("token");
  const user = JSON.parse(localStorage.getItem("user"));
  const socket = getProjectSocket();

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [typingUser, setTypingUser] = useState("");
  const [sending, setSending] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState("");

  const bottomRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const preserveScrollRef = useRef(null);
  const localTypingTimerRef = useRef(null);
  const remoteTypingTimerRef = useRef(null);
  const requestSequenceRef = useRef(0);
  const activeProjectRef = useRef(projectId);

  useEffect(() => {
    activeProjectRef.current = projectId;
  }, [projectId]);

  const loadMessages = useCallback(async () => {
    const requestId = ++requestSequenceRef.current;
    preserveScrollRef.current = null;
    setMessages([]);
    setHasMoreMessages(false);
    setNextCursor(null);
    setError("");

    try {
      const res = await axios.get(`${API}/${projectId}`, {
        params: { limit: 50 },
        headers: { Authorization: `Bearer ${token}` },
      });

      if (requestId !== requestSequenceRef.current) return;
      setMessages(res.data.messages || []);
      setHasMoreMessages(Boolean(res.data.hasMore));
      setNextCursor(res.data.nextCursor || null);
    } catch (err) {
      if (requestId !== requestSequenceRef.current) return;
      setError(err.response?.data?.message || "Unable to load project chat.");
    }
  }, [projectId, token]);

  useEffect(() => {
    loadMessages();
    return () => {
      requestSequenceRef.current += 1;
      clearTimeout(localTypingTimerRef.current);
      clearTimeout(remoteTypingTimerRef.current);
    };
  }, [loadMessages]);

  useEffect(() => {
    if (preserveScrollRef.current && messagesContainerRef.current) {
      const container = messagesContainerRef.current;
      const previous = preserveScrollRef.current;
      container.scrollTop = container.scrollHeight - previous.height + previous.top;
      preserveScrollRef.current = null;
      return;
    }

    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleNewMessage = (message) => {
      if (String(message?.project) !== String(projectId)) return;
      setMessages((current) => {
        if (current.some((item) => String(item._id) === String(message._id))) {
          return current;
        }
        return [...current, message];
      });
    };

    const handleTyping = ({ user: typingName } = {}) => {
      setTypingUser(typingName || "A team member");
      clearTimeout(remoteTypingTimerRef.current);
      remoteTypingTimerRef.current = window.setTimeout(() => {
        setTypingUser("");
      }, 1500);
    };

    const handleStopTyping = () => {
      setTypingUser("");
      clearTimeout(remoteTypingTimerRef.current);
    };

    socket.on("new_project_message", handleNewMessage);
    socket.on("project_typing", handleTyping);
    socket.on("project_stop_typing", handleStopTyping);

    return () => {
      socket.off("new_project_message", handleNewMessage);
      socket.off("project_typing", handleTyping);
      socket.off("project_stop_typing", handleStopTyping);
      clearTimeout(remoteTypingTimerRef.current);
    };
  }, [socket, projectId]);

  const loadOlderMessages = async () => {
    if (!hasMoreMessages || !nextCursor || loadingOlder) return;

    const container = messagesContainerRef.current;
    const previousScroll = container
      ? { height: container.scrollHeight, top: container.scrollTop }
      : null;

    try {
      setLoadingOlder(true);
      const res = await axios.get(`${API}/${projectId}`, {
        params: { limit: 50, before: nextCursor },
        headers: { Authorization: `Bearer ${token}` },
      });

      if (activeProjectRef.current !== projectId) return;

      const older = res.data.messages || [];
      preserveScrollRef.current = previousScroll;
      setMessages((current) => {
        const existing = new Set(current.map((item) => String(item._id)));
        return [
          ...older.filter((item) => !existing.has(String(item._id))),
          ...current,
        ];
      });
      setHasMoreMessages(Boolean(res.data.hasMore));
      setNextCursor(res.data.nextCursor || null);
    } catch (err) {
      if (activeProjectRef.current === projectId) {
        setError(err.response?.data?.message || "Unable to load older messages.");
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  async function sendMessage() {
    const message = text.trim();
    if (!message || sending || message.length > 4000) return;

    try {
      setSending(true);
      const response = await axios.post(
        `${API}/${projectId}`,
        { message },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const sentMessage = response.data?.message;
      if (sentMessage) {
        setMessages((current) => {
          if (current.some((item) => String(item._id) === String(sentMessage._id))) {
            return current;
          }
          return [...current, sentMessage];
        });
      }

      clearTimeout(localTypingTimerRef.current);
      socket?.emit("project_stop_typing", projectId);
      setTypingUser("");
      setText("");
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to send this message.");
    } finally {
      setSending(false);
    }
  }

  function handleTyping(event) {
    const nextText = event.target.value;
    setText(nextText);
    socket?.emit("project_typing", { projectId });

    clearTimeout(localTypingTimerRef.current);
    localTypingTimerRef.current = window.setTimeout(() => {
      socket?.emit("project_stop_typing", projectId);
    }, 1200);
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-[#263243] bg-[#111827]">
      <div className="border-b border-[#263243] px-6 py-5">
        <h2 className="font-semibold text-white">Workspace Chat</h2>
        <p className="mt-1 text-xs text-gray-500">Real-time collaboration</p>
      </div>

      <div
        ref={messagesContainerRef}
        className="flex-1 space-y-4 overflow-y-auto p-5"
      >
        {hasMoreMessages && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={loadOlderMessages}
              disabled={loadingOlder}
              className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-slate-300 transition hover:border-cyan-400/30 hover:text-cyan-200 disabled:cursor-wait disabled:opacity-60"
            >
              {loadingOlder ? "Loading older messages…" : "Load older messages"}
            </button>
          </div>
        )}

        {error && (
          <p role="status" className="rounded-xl border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        {messages.map((msg) => {
          const senderId = msg.sender?._id || msg.sender?.id;
          const currentUserId = user?.id || user?._id;
          const mine = Boolean(
            senderId && currentUserId && String(senderId) === String(currentUserId)
          );

          return (
            <div
              key={msg._id}
              className={`flex ${mine ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                  mine
                    ? "bg-cyan-400 text-black"
                    : "border border-[#263243] bg-[#0B1220]"
                }`}
              >
                {!mine && (
                  <div className="mb-2 text-xs font-semibold text-cyan-400">
                    {msg.sender?.name}
                  </div>
                )}
                <p className="leading-6">{msg.message}</p>
                <div className={`mt-2 text-[10px] ${mine ? "text-black/60" : "text-gray-500"}`}>
                  {new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
              </div>
            </div>
          );
        })}

        {typingUser && (
          <div className="text-xs italic text-cyan-400">
            {typingUser} is typing...
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="border-t border-[#263243] p-4">
        <div className="flex gap-3">
          <input
            value={text}
            maxLength={4000}
            onChange={handleTyping}
            onBlur={() => {
              clearTimeout(localTypingTimerRef.current);
              socket?.emit("project_stop_typing", projectId);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Message your team..."
            className="flex-1 rounded-xl border border-[#263243] bg-[#0B1220] px-4 py-3 outline-none transition focus:border-cyan-400"
          />

          <button
            type="button"
            disabled={sending || !text.trim()}
            onClick={sendMessage}
            className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-400 text-black transition hover:bg-cyan-300 disabled:opacity-60"
          >
            {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ProjectChat;
