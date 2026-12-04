import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import {
  createPrivateEventPayload,
  getConversationPeerId,
  isProjectMember,
  verifySocketToken,
} from "../src/socket/socketSecurity.js";

const secret = "devconnect-socket-security-test-secret";
const userA = "64b000000000000000000001";
const userB = "64b000000000000000000002";
const userC = "64b000000000000000000003";
const projectId = "64b000000000000000000010";
const conversationId = "64b000000000000000000020";

test("socket token verification accepts a valid signed user token", () => {
  const token = jwt.sign({ id: userA }, secret, { expiresIn: "1m" });
  assert.equal(verifySocketToken(token, secret).id, userA);
});

test("socket token verification rejects missing, invalid, expired and malformed tokens", () => {
  assert.throws(() => verifySocketToken(null, secret), /Authentication required/);
  assert.throws(() => verifySocketToken("not-a-jwt", secret));
  const expired = jwt.sign({ id: userA }, secret, { expiresIn: -1 });
  assert.throws(() => verifySocketToken(expired, secret), /expired/i);
  const malformedId = jwt.sign({ id: "not-an-object-id" }, secret);
  assert.throws(() => verifySocketToken(malformedId, secret), /Invalid authentication token/);
});

test("project room authorization requires actual project membership", () => {
  const project = { _id: projectId, members: [{ user: userA }, { user: userB }] };
  assert.equal(isProjectMember(project, userA), true);
  assert.equal(isProjectMember(project, userC), false);
  assert.equal(isProjectMember(null, userA), false);
});

test("direct conversation peer lookup rejects non-participants and malformed conversations", () => {
  const conversation = { _id: conversationId, participants: [userA, userB] };
  assert.equal(getConversationPeerId(conversation, userA), userB);
  assert.equal(getConversationPeerId(conversation, userB), userA);
  assert.equal(getConversationPeerId(conversation, userC), null);
  assert.equal(getConversationPeerId({ participants: [userA] }, userA), null);
  assert.equal(getConversationPeerId({ participants: [userA, userB, userC] }, userA), null);
});

test("private event payload uses the authenticated server-side sender id", () => {
  assert.deepEqual(createPrivateEventPayload(userA, conversationId), {
    senderId: userA,
    conversationId,
  });
});
