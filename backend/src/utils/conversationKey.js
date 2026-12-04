/**
 * Build a stable key for a direct conversation, independent of participant order.
 * Callers must validate that both values are valid MongoDB ObjectIds first.
 */
export const createConversationKey = (firstUserId, secondUserId) => {
  const ids = [String(firstUserId), String(secondUserId)].sort();
  return ids.join(":");
};
