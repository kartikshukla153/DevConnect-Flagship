import test from "node:test";
import assert from "node:assert/strict";
import { validateEnvironment } from "../src/config/env.js";

const validEnvironment = {
  NODE_ENV: "production",
  MONGO_URI: "mongodb://localhost:27017/devconnect",
  JWT_SECRET: "0123456789abcdef0123456789abcdef",
  CORS_ORIGINS: "https://devconnect.example.com",
  PORT: "5000",
};

test("accepts a valid production environment", () => {
  assert.equal(validateEnvironment({ ...validEnvironment }), true);
});

test("rejects a short JWT secret", () => {
  assert.throws(
    () => validateEnvironment({
      ...validEnvironment,
      JWT_SECRET: "too-short",
    }),
    /at least 32 characters/
  );
});

test("requires explicit production CORS origins", () => {
  assert.throws(
    () => validateEnvironment({
      ...validEnvironment,
      CORS_ORIGINS: "",
      FRONTEND_URL: "",
    }),
    /requires CORS_ORIGINS or FRONTEND_URL/
  );
});

test("rejects insecure or local production CORS origins", () => {
  for (const origin of [
    "http://devconnect.example.com",
    "https://localhost:5173",
    "*",
  ]) {
    assert.throws(
      () => validateEnvironment({
        ...validEnvironment,
        CORS_ORIGINS: origin,
      }),
      /exact HTTPS origins/
    );
  }
});

test("rejects partial Cloudinary credentials", () => {
  assert.throws(
    () => validateEnvironment({
      ...validEnvironment,
      CLOUDINARY_CLOUD_NAME: "cloud",
    }),
    /Cloudinary configuration is incomplete/
  );
});

test("rejects invalid port values", () => {
  assert.throws(
    () => validateEnvironment({
      ...validEnvironment,
      PORT: "70000",
    }),
    /PORT must be an integer/
  );
});


test("rejects an empty production CORS origin list", () => {
  assert.throws(
    () => validateEnvironment({
      ...validEnvironment,
      CORS_ORIGINS: ", ,",
      FRONTEND_URL: "",
    }),
    /at least one valid CORS origin/
  );
});
