import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_TASK_PRIORITIES,
  isAllowedTaskPriority,
  TASK_USER_PUBLIC_FIELDS,
} from "../src/utils/taskSecurity.js";

test("task priority allowlist matches every priority supported by the Task model", () => {
  assert.deepEqual(ALLOWED_TASK_PRIORITIES, ["low", "medium", "high", "urgent"]);
  for (const priority of ALLOWED_TASK_PRIORITIES) {
    assert.equal(isAllowedTaskPriority(priority), true);
  }
});

test("task priority validation rejects unknown and non-string values", () => {
  for (const priority of ["critical", "owner", "", null, undefined, 1, {}, []]) {
    assert.equal(isAllowedTaskPriority(priority), false);
  }
});

test("task member population excludes private email addresses", () => {
  assert.equal(TASK_USER_PUBLIC_FIELDS, "name profilePicture");
  assert.equal(TASK_USER_PUBLIC_FIELDS.includes("email"), false);
});
