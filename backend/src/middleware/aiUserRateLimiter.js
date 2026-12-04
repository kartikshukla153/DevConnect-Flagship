import AiUsageBucket from "../models/AiUsageBucket.js";
import { createUserRateLimiter } from "../utils/aiRateLimitPolicy.js";

const consumePersistentBucket = async ({
  userId,
  period,
  windowStart,
  resetAt,
}) => {
  const key = `ai:${userId}:${period}:${windowStart}`;
  // Keep expired buckets briefly so TTL cleanup lag cannot cause a key
  // collision at the next fixed window.
  const expiresAt = new Date(resetAt + 60 * 60 * 1000);

  try {
    const bucket = await AiUsageBucket.findOneAndUpdate(
      { key },
      {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt },
      },
      {
        upsert: true,
        new: true,
      }
    ).lean();

    return bucket.count;
  } catch (error) {
    // Concurrent first writes can race on the unique key. Retry as a
    // normal atomic increment after the winning insert becomes visible.
    if (error?.code !== 11000) throw error;

    const bucket = await AiUsageBucket.findOneAndUpdate(
      { key },
      { $inc: { count: 1 } },
      { new: true }
    ).lean();

    if (!bucket) throw error;
    return bucket.count;
  }
};

export const aiUserRateLimiter = createUserRateLimiter({
  consume: consumePersistentBucket,
  minuteLimit: Number(process.env.AI_USER_LIMIT_PER_MINUTE) || 20,
  dailyLimit: Number(process.env.AI_USER_LIMIT_PER_DAY) || 200,
});
