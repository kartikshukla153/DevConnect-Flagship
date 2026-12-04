import { useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";

function TaskCommentItem({ comment, canEdit, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState(comment.content || "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function save() {
    const nextContent = content.trim();
    if (!nextContent || nextContent.length > 3000) return;

    setSaving(true);
    try {
      await onUpdate(comment._id, nextContent);
      setEditing(false);
    } catch (error) {
      window.alert(error.response?.data?.message || "Unable to update comment");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm("Delete this comment? This cannot be undone.")) return;

    setDeleting(true);
    try {
      await onDelete(comment._id);
    } catch (error) {
      window.alert(error.response?.data?.message || "Unable to delete comment");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <article className="rounded-2xl border border-[#263243] bg-[#0B1220] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-500 font-bold text-black">
            {comment.author?.name?.charAt(0)?.toUpperCase() || "U"}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold">{comment.author?.name || "Unknown user"}</p>
            <p className="text-xs text-gray-500">
              {new Date(comment.createdAt).toLocaleString()}
              {comment.edited && " · edited"}
            </p>
          </div>
        </div>

        {canEdit && !editing && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setEditing(true)}
              aria-label="Edit comment"
              title="Edit comment"
              className="rounded-lg p-2 text-gray-400 transition hover:bg-cyan-500/10 hover:text-cyan-300"
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              onClick={remove}
              disabled={deleting}
              aria-label="Delete comment"
              title="Delete comment"
              className="rounded-lg p-2 text-gray-400 transition hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
            >
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>

      {editing ? (
        <div className="mt-4 space-y-3">
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            maxLength={3000}
            rows={3}
            autoFocus
            className="w-full rounded-xl border border-[#263243] bg-[#111827] p-3 text-sm text-gray-200 outline-none focus:border-cyan-500"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-gray-500">{content.length}/3000</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setContent(comment.content || ""); setEditing(false); }}
                disabled={saving}
                className="flex items-center gap-1 rounded-lg border border-[#263243] px-3 py-2 text-xs text-gray-300 hover:bg-white/5 disabled:opacity-50"
              >
                <X size={14} /> Cancel
              </button>
              <button
                type="button"
                onClick={save}
                disabled={saving || !content.trim() || content.trim() === comment.content}
                className="flex items-center gap-1 rounded-lg bg-cyan-400 px-3 py-2 text-xs font-semibold text-black hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Check size={14} /> {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-4 whitespace-pre-wrap break-words leading-7 text-gray-300">
          {comment.content}
        </p>
      )}
    </article>
  );
}

export default TaskCommentItem;
