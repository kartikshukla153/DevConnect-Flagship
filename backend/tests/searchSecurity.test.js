import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SEARCH_PAGE_SIZE,
  escapeRegex,
  getSearchPagination,
  getSearchTerm,
} from "../src/utils/searchSecurity.js";

test("search terms are treated as literal text rather than regex syntax", () => {
  assert.equal(escapeRegex("dev.*(connect)+"), "dev\\.\\*\\(connect\\)\\+");
});

test("search pagination applies safe defaults and a hard maximum", () => {
  assert.deepEqual(getSearchPagination({}), {
    page: 1,
    limit: DEFAULT_SEARCH_PAGE_SIZE,
    skip: 0,
  });
  assert.deepEqual(getSearchPagination({ page: "3", limit: "500" }), {
    page: 3,
    limit: 50,
    skip: 100,
  });
  assert.equal(getSearchPagination({ page: "-1", limit: "0" }).page, 1);
});

test("search input is trimmed and bounded", () => {
  assert.equal(getSearchTerm("  React  "), "React");
  assert.equal(getSearchTerm("x".repeat(150)).length, 100);
  assert.equal(getSearchTerm({ $gt: "" }), "");
});
