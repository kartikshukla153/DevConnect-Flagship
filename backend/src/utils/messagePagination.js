export const DEFAULT_MESSAGE_PAGE_SIZE = 50;
export const MAX_MESSAGE_PAGE_SIZE = 100;

export const getMessagePageSize = (value) => {
  const requested = Number.parseInt(value, 10);
  return Number.isInteger(requested) && requested > 0
    ? Math.min(requested, MAX_MESSAGE_PAGE_SIZE)
    : DEFAULT_MESSAGE_PAGE_SIZE;
};

export const buildBeforeMessageFilter = (conversationId, cursorMessage) => ({
  conversation: conversationId,
  $or: [
    { createdAt: { $lt: cursorMessage.createdAt } },
    {
      createdAt: cursorMessage.createdAt,
      _id: { $lt: cursorMessage._id },
    },
  ],
});

export const buildMessagePage = (records, limit) => {
  const hasMore = records.length > limit;
  const messages = records.slice(0, limit);
  const nextCursor = hasMore && messages.length
    ? String(messages[messages.length - 1]._id)
    : null;

  messages.reverse();
  return { messages, hasMore, nextCursor };
};
