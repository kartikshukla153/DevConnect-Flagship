export const normalizeExternalUrl = (value) => {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return "";
  if (raw.length > 500) return null;

  const candidate = /^https?:\/\//i.test(raw)
    ? raw
    : `https://${raw}`;

  try {
    const url = new URL(candidate);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
};

export const validateProfileFields = ({
  username = "",
  headline = "",
  bio = "",
  skills = [],
  location = "",
}) => {
  if (
    username.length > 40 ||
    headline.length > 120 ||
    bio.length > 1500 ||
    skills.length > 50 ||
    skills.some((skill) => skill.length > 60) ||
    location.length > 150
  ) {
    return {
      valid: false,
      message: "Profile fields exceed their allowed length or item limits",
    };
  }

  return { valid: true, message: "" };
};
