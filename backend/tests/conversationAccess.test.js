import test from "node:test";
import assert from "node:assert/strict";
import { escapeRegex } from "../src/utils/conversationAccess.js";

test("search input is escaped before use as a regular expression", () => {
  assert.equal(escapeRegex("hello.*(world)"), "hello\\.\\*\\(world\\)");
  assert.equal(new RegExp(escapeRegex("a+b")).test("a+b"), true);
  assert.equal(new RegExp(escapeRegex("a+b")).test("aaab"), false);
});
