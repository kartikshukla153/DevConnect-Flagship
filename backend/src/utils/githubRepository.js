const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPOSITORY_PATTERN = /^[A-Za-z0-9_.-]{1,100}$/;

export const isValidGitHubRepositoryParts = (owner, repo) => {
  if (typeof owner !== "string" || typeof repo !== "string") return false;
  const normalizedRepo = repo.replace(/\.git$/i, "");

  return (
    OWNER_PATTERN.test(owner) &&
    normalizedRepo !== "." &&
    normalizedRepo !== ".." &&
    REPOSITORY_PATTERN.test(normalizedRepo)
  );
};

export const parseGitHubRepositoryUrl = (value) => {
  if (typeof value !== "string" || value.length > 500) return null;

  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== "https:" ||
      url.hostname.toLowerCase() !== "github.com" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return null;
    }

    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length !== 2) return null;

    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, "");
    if (!isValidGitHubRepositoryParts(owner, repo)) return null;

    return {
      owner,
      repo,
      url: `https://github.com/${owner}/${repo}`,
    };
  } catch {
    return null;
  }
};
