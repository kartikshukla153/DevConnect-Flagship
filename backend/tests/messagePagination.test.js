import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBeforeMessageFilter,
  buildMessagePage,
  getMessagePageSize,
} from "../src/utils/messagePagination.js";

test("message page size has safe defaults and a hard upper bound", () => {
  assert.equal(getMessagePageSize(undefined), 50);
  assert.equal(getMessagePageSize("20"), 20);
  assert.equal(getMessagePageSize("500"), 100);
  assert.equal(getMessagePageSize("0"), 50);
});

test("message cursor filter uses timestamp and ObjectId tie-breaking", () => {
  const conversationId = "conversation-id";
  const cursor = { _id: "message-id", createdAt: new Date("2026-01-01T00:00:00Z") };
  assert.deepEqual(buildBeforeMessageFilter(conversationId, cursor), {
    conversation: conversationId,
    $or: [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor._id } },
    ],
  });
});

test("message page is returned oldest-first and exposes the next cursor", () => {
  const records = [
    { _id: "m3" },
    { _id: "m2" },
    { _id: "m1" },
  ];
  const page = buildMessagePage(records, 2);
  assert.deepEqual(page, {
    messages: [{ _id: "m2" }, { _id: "m3" }],
    hasMore: true,
    nextCursor: "m2",
  });
});
