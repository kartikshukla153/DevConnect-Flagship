const INVITABLE_ROLES = new Set(["admin", "member"]);
const MANAGEABLE_ROLES = new Set(["admin", "member"]);

export const isInvitationRecipient = (invitation, userId) => {
  return Boolean(
    invitation?.receiver &&
    userId &&
    invitation.receiver.toString() === userId.toString()
  );
};

export const normalizeInvitationRole = (role, inviterRole) => {
  const normalizedRole = role || "member";

  if (!INVITABLE_ROLES.has(normalizedRole)) {
    return null;
  }

  // Project admins may invite regular members, but only the owner
  // may grant another user admin privileges.
  if (normalizedRole === "admin" && inviterRole !== "owner") {
    return null;
  }

  return normalizedRole;
};

export const isManageableMemberRole = (role) => {
  return MANAGEABLE_ROLES.has(role);
};
