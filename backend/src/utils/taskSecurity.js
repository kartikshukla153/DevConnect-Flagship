/**
 * Shared task security and response-shaping rules.
 * Keep these aligned with the Task Mongoose schema.
 */
export const ALLOWED_TASK_PRIORITIES = Object.freeze([
  "low",
  "medium",
  "high",
  "urgent",
]);

// Project members need names for task assignment displays, not private emails.
export const TASK_USER_PUBLIC_FIELDS = "name profilePicture";

export const isAllowedTaskPriority = (priority) =>
  ALLOWED_TASK_PRIORITIES.includes(priority);
