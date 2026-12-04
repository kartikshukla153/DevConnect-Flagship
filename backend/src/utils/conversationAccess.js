/** Escape user input before embedding it in a MongoDB regular expression. */
export const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
