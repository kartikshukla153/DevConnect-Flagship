export const getFixedWindow = (nowMs, windowMs) => {
  if (!Number.isFinite(nowMs) || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new TypeError("A valid timestamp and positive window are required.");
  }

  const windowStart = Math.floor(nowMs / windowMs) * windowMs;

  return {
    windowStart,
    resetAt: windowStart + windowMs,
  };
};

/**
 * Create a fail-closed user limiter. The injected consume function must
 * atomically increment a shared counter and return its new count.
 */
export const createUserRateLimiter = ({
  consume,
  minuteLimit = 20,
  dailyLimit = 200,
  now = Date.now,
}) => {
  if (typeof consume !== "function") {
    throw new TypeError("A persistent usage counter is required.");
  }

  return async (req, res, next) => {
    const userId = req.user?._id?.toString();

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const currentTime = now();
    const minute = getFixedWindow(currentTime, 60_000);
    const day = getFixedWindow(currentTime, 86_400_000);

    try {
      const minuteCount = await consume({
        userId,
        period: "minute",
        windowStart: minute.windowStart,
        resetAt: minute.resetAt,
      });

      const dailyCount = minuteCount > minuteLimit
        ? null
        : await consume({
            userId,
            period: "day",
            windowStart: day.windowStart,
            resetAt: day.resetAt,
          });

      const exceededMinute = minuteCount > minuteLimit;
      const exceededDay = dailyCount !== null && dailyCount > dailyLimit;

      res.setHeader("RateLimit-Limit", String(minuteLimit));
      res.setHeader(
        "RateLimit-Remaining",
        String(Math.max(minuteLimit - minuteCount, 0))
      );
      res.setHeader("RateLimit-Reset", String(Math.max(0, Math.ceil((minute.resetAt - currentTime) / 1000))));

      if (exceededMinute || exceededDay) {
        const resetAt = exceededDay ? day.resetAt : minute.resetAt;
        const retryAfter = Math.max(
          1,
          Math.ceil((resetAt - currentTime) / 1000)
        );

        res.setHeader("Retry-After", String(retryAfter));

        return res.status(429).json({
          success: false,
          message: exceededDay
            ? "Your daily AI usage limit has been reached. Please try again later."
            : "Too many AI requests. Please wait before trying again.",
          retryAfter,
        });
      }

      return next();
    } catch (error) {
      // AI access fails closed: a database outage must not silently remove
      // the application's provider-cost protection.
      console.error("AI usage limiter unavailable:", {
        name: error?.name,
        code: error?.code,
      });

      return res.status(503).json({
        success: false,
        message: "AI usage protection is temporarily unavailable. Please retry shortly.",
      });
    }
  };
};
