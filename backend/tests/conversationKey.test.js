import test from "node:test";
import assert from "node:assert/strict";
import { createConversationKey } from "../src/utils/conversationKey.js";

test("direct conversation key is independent of participant order", () => {
  assert.equal(
    createConversationKey("user-b", "user-a"),
    createConversationKey("user-a", "user-b")
  );
});

test("direct conversation key keeps distinct participant pairs separate", () => {
  assert.notEqual(
    createConversationKey("user-a", "user-b"),
    createConversationKey("user-a", "user-c")
  );
});
