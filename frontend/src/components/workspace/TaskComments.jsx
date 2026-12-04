import { API_BASE_URL } from "../../config/api.js";
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";

import TaskCommentItem from "./TaskCommentItem";
import TaskCommentInput from "./TaskCommentInput";
import { getProjectSocket } from "../../socket/projectSocket";
import useAuth from "../../hooks/useAuth";

const API = API_BASE_URL;

function TaskComments({ task }) {
  const { token, user } = useAuth();
  const [comments, setComments] = useState([]);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  const loadComments = useCallback(async () => {
    if (!task?._id || !token) return;

    try {
      setError("");
      const res = await axios.get(`${API}/task-comments/${task._id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setComments(res.data.comments || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load comments");
    }
  }, [task?._id, token]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  useEffect(() => {
    const socket = getProjectSocket();
    if (!socket || !task?._id) return;

    const handleAdded = (comment) => {
      const commentTaskId = comment.task?._id || comment.task;
      if (String(commentTaskId) !== String(task._id)) return;
      setComments((current) => {
        if (current.some((item) => item._id === comment._id)) return current;
        return [...current, comment];
      });
    };

    socket.on("task_comment_added", handleAdded);
    return () => socket.off("task_comment_added", handleAdded);
  }, [task?._id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [comments]);

  async function updateComment(commentId, content) {
    const res = await axios.put(`${API}/task-comments/${commentId}`, { content }, {
      headers: { Authorization: `Bearer ${token}` },
    });
    setComments((current) => current.map((item) =>
      item._id === commentId ? res.data.comment : item
    ));
  }

  async function deleteComment(commentId) {
    await axios.delete(`${API}/task-comments/${commentId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    setComments((current) => current.filter((item) => item._id !== commentId));
  }

  return (
    <div className="mt-8">
      <h3 className="mb-5 text-lg font-semibold">Discussion</h3>

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-300">
          {error}
        </p>
      )}

      <div className="space-y-4">
        {comments.map((comment) => {
          const authorId = comment.author?._id || comment.author;
          const canEdit = Boolean(user?.id && authorId && String(user.id) === String(authorId));

          return (
            <TaskCommentItem
              key={comment._id}
              comment={comment}
              canEdit={canEdit}
              onUpdate={updateComment}
              onDelete={deleteComment}
            />
          );
        })}
        {comments.length === 0 && !error && (
          <p className="rounded-xl border border-dashed border-[#263243] p-5 text-center text-sm text-gray-500">
            No comments yet. Start the discussion.
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      <TaskCommentInput task={task} onAdded={loadComments} />
    </div>
  );
}

export default TaskComments;