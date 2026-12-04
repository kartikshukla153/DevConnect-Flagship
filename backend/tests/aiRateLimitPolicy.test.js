import test from "node:test";
import assert from "node:assert/strict";
import {
  createUserRateLimiter,
  getFixedWindow,
} from "../src/utils/aiRateLimitPolicy.js";

const createResponse = () => ({
  statusCode: 200,
  headers: {},
  body: null,
  setHeader(name, value) {
    this.headers[name] = value;
  },
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test("fixed windows align to the start of their interval", () => {
  assert.deepEqual(getFixedWindow(125_000, 60_000), {
    windowStart: 120_000,
    resetAt: 180_000,
  });
});

test("AI limiter enforces a shared per-user minute limit", async () => {
  const counts = new Map();
  const consume = async ({ userId, period, windowStart }) => {
    const key = `${userId}:${period}:${windowStart}`;
    const count = (counts.get(key) || 0) + 1;
    counts.set(key, count);
    return count;
  };
  const middleware = createUserRateLimiter({
    consume,
    minuteLimit: 2,
    dailyLimit: 10,
    now: () => 125_000,
  });

  for (let index = 0; index < 2; index += 1) {
    const res = createResponse();
    let continued = false;
    await middleware(
      { user: { _id: "user-1" } },
      res,
      () => { continued = true; }
    );
    assert.equal(continued, true);
    assert.equal(res.statusCode, 200);
  }

  const blocked = createResponse();
  let continued = false;
  await middleware(
    { user: { _id: "user-1" } },
    blocked,
    () => { continued = true; }
  );

  assert.equal(continued, false);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.body.retryAfter, 55);
});

test("AI limiter enforces the daily user limit", async () => {
  let dailyCount = 0;
  const middleware = createUserRateLimiter({
    consume: async ({ period }) => (
      period === "day" ? ++dailyCount : 1
    ),
    minuteLimit: 10,
    dailyLimit: 1,
    now: () => 125_000,
  });

  const first = createResponse();
  let firstContinued = false;
  await middleware(
    { user: { _id: "user-2" } },
    first,
    () => { firstContinued = true; }
  );
  assert.equal(firstContinued, true);

  const second = createResponse();
  await middleware(
    { user: { _id: "user-2" } },
    second,
    () => {}
  );
  assert.equal(second.statusCode, 429);
  assert.match(second.body.message, /daily AI usage limit/i);
});

test("AI limiter fails closed when the shared usage store is unavailable", async () => {
  const middleware = createUserRateLimiter({
    consume: async () => { throw new Error("database unavailable"); },
    now: () => 125_000,
  });
  const res = createResponse();

  await middleware({ user: { _id: "user-3" } }, res, () => {
    assert.fail("next must not run when usage protection is unavailable");
  });

  assert.equal(res.statusCode, 503);
});

test("AI limiter rejects requests without an authenticated user", async () => {
  const middleware = createUserRateLimiter({
    consume: async () => 1,
    now: () => 125_000,
  });
  const res = createResponse();

  await middleware({}, res, () => {
    assert.fail("next must not run without an authenticated user");
  });

  assert.equal(res.statusCode, 401);
});
