import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidGitHubRepositoryParts,
  parseGitHubRepositoryUrl,
} from "../src/utils/githubRepository.js";

test("parses and canonicalizes a valid HTTPS GitHub repository URL", () => {
  assert.deepEqual(parseGitHubRepositoryUrl("https://github.com/openai/devconnect.git/"), {
    owner: "openai",
    repo: "devconnect",
    url: "https://github.com/openai/devconnect",
  });
});

test("rejects non-GitHub hosts, non-HTTPS URLs, credentials and URL parameters", () => {
  assert.equal(parseGitHubRepositoryUrl("http://github.com/openai/devconnect"), null);
  assert.equal(parseGitHubRepositoryUrl("https://github.example/openai/devconnect"), null);
  assert.equal(parseGitHubRepositoryUrl("https://user:pass@github.com/openai/devconnect"), null);
  assert.equal(parseGitHubRepositoryUrl("https://github.com/openai/devconnect?redirect=1"), null);
});

test("rejects path-like owner and repository values", () => {
  assert.equal(parseGitHubRepositoryUrl("https://github.com/openai/../private"), null);
  assert.equal(isValidGitHubRepositoryParts("openai", ".."), false);
  assert.equal(isValidGitHubRepositoryParts("openai", "repo/other"), false);
});
