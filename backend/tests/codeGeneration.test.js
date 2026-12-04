import test from "node:test";
import assert from "node:assert/strict";
import { normalizeGeneratedFiles } from "../src/utils/codeGeneration.js";

test("normalizes a valid generated file response", () => {
  assert.deepEqual(
    normalizeGeneratedFiles([
      {
        filename: "src/routes/index.js",
        description: "API routes",
        language: "javascript",
        code: "export default {};",
      },
    ]),
    [
      {
        filename: "src/routes/index.js",
        description: "API routes",
        language: "javascript",
        code: "export default {};",
      },
    ]
  );
});

test("rejects path traversal and absolute generated filenames", () => {
  assert.throws(
    () => normalizeGeneratedFiles([{ filename: "../secrets.txt", code: "x" }]),
    /unsafe filename/i
  );
  assert.throws(
    () => normalizeGeneratedFiles([{ filename: "/tmp/file.js", code: "x" }]),
    /unsafe filename/i
  );
});

test("falls back to plain text for unsupported generated language identifiers", () => {
  const [file] = normalizeGeneratedFiles([
    { filename: "example.txt", language: "javascript onerror=alert(1)", code: "safe text" },
  ]);
  assert.equal(file.language, "text");
});

test("rejects oversized generated output", () => {
  assert.throws(
    () => normalizeGeneratedFiles([{ filename: "large.js", code: "x".repeat(20_001) }]),
    /invalid or oversized code/i
  );
  assert.throws(
    () => normalizeGeneratedFiles(Array.from({ length: 9 }, (_, index) => ({ filename: `file-${index}.js`, code: "x" }))),
    /8-file limit/i
  );
});
