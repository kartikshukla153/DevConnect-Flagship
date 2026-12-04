import test from "node:test";
import assert from "node:assert/strict";
import {
  isInvitationRecipient,
  isManageableMemberRole,
  normalizeInvitationRole,
} from "../src/utils/invitationSecurity.js";

const receiverId = "64b000000000000000000001";
const otherId = "64b000000000000000000002";

test("only the addressed user is an invitation recipient", () => {
  assert.equal(isInvitationRecipient({ receiver: receiverId }, receiverId), true);
  assert.equal(isInvitationRecipient({ receiver: receiverId }, otherId), false);
  assert.equal(isInvitationRecipient(null, receiverId), false);
});

test("invitation roles are allowlisted and admins cannot grant admin access", () => {
  assert.equal(normalizeInvitationRole(undefined, "owner"), "member");
  assert.equal(normalizeInvitationRole("admin", "owner"), "admin");
  assert.equal(normalizeInvitationRole("admin", "admin"), null);
  assert.equal(normalizeInvitationRole("owner", "owner"), null);
  assert.equal(normalizeInvitationRole("superadmin", "owner"), null);
});

test("member management cannot assign or modify the owner role", () => {
  assert.equal(isManageableMemberRole("admin"), true);
  assert.equal(isManageableMemberRole("member"), true);
  assert.equal(isManageableMemberRole("owner"), false);
  assert.equal(isManageableMemberRole("superadmin"), false);
});
