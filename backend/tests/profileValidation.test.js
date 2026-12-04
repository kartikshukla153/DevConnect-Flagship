import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeExternalUrl,
  validateProfileFields,
} from "../src/utils/profileValidation.js";

test("normalizes valid profile links to absolute HTTP(S) URLs", () => {
  assert.equal(normalizeExternalUrl("github.com/example"), "https://github.com/example");
  assert.equal(normalizeExternalUrl("https://example.com"), "https://example.com/");
  assert.equal(normalizeExternalUrl(""), "");
});

test("rejects executable schemes, credentials and oversized links", () => {
  assert.equal(normalizeExternalUrl("javascript:alert(1)"), null);
  assert.equal(normalizeExternalUrl("data:text/html,hello"), null);
  assert.equal(normalizeExternalUrl("https://user:pass@example.com"), null);
  assert.equal(normalizeExternalUrl("https://example.com/" + "x".repeat(500)), null);
});

test("enforces profile field and collection limits", () => {
  assert.equal(validateProfileFields({ username: "dev", skills: ["React"] }).valid, true);
  assert.equal(validateProfileFields({ bio: "x".repeat(1501) }).valid, false);
  assert.equal(validateProfileFields({ skills: Array.from({ length: 51 }, () => "React") }).valid, false);
});
