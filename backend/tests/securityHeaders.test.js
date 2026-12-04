import test from "node:test";
import assert from "node:assert/strict";
import { securityHeaders } from "../src/middleware/securityHeaders.js";

const createResponse = () => {
  const headers = {};
  return {
    headers,
    setHeader(name, value) {
      headers[name] = value;
    },
  };
};

test("sets baseline browser security headers", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  delete process.env.NODE_ENV;

  try {
    const res = createResponse();
    let continued = false;
    securityHeaders({}, res, () => { continued = true; });

    assert.equal(continued, true);
    assert.equal(res.headers["X-Content-Type-Options"], "nosniff");
    assert.equal(res.headers["X-Frame-Options"], "DENY");
    assert.equal(
      res.headers["Referrer-Policy"],
      "strict-origin-when-cross-origin"
    );
    assert.equal(
      res.headers["Permissions-Policy"],
      "camera=(), microphone=(), geolocation=()"
    );
    assert.equal(res.headers["Strict-Transport-Security"], undefined);
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }
});

test("enables HSTS only in production", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";

  try {
    const res = createResponse();
    securityHeaders({}, res, () => {});
    assert.equal(
      res.headers["Strict-Transport-Security"],
      "max-age=15552000"
    );
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }
});
