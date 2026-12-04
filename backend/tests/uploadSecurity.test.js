import test from "node:test";
import assert from "node:assert/strict";
import { detectImageMimeType } from "../src/middleware/uploadMiddleware.js";

test("detects supported image formats from their binary signatures", () => {
  const samples = [
    ["image/jpeg", Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00])],
    ["image/png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00])],
    ["image/gif", Buffer.from("GIF89a000000")],
    ["image/webp", Buffer.from("RIFF0000WEBP")],
  ];

  for (const [expected, sample] of samples) {
    assert.equal(detectImageMimeType(sample), expected);
  }
});

test("rejects renamed non-image content and undersized buffers", () => {
  assert.equal(detectImageMimeType(Buffer.from("<script>alert(1)</script>")), null);
  assert.equal(detectImageMimeType(Buffer.from([0xff, 0xd8, 0xff])), null);
  assert.equal(detectImageMimeType(null), null);
});
