export const DEFAULT_SEARCH_PAGE_SIZE = 20;
export const MAX_SEARCH_PAGE_SIZE = 50;
export const MAX_SEARCH_LENGTH = 100;

export const escapeRegex = (value = "") =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getSearchPagination = (query = {}) => {
  const requestedPage = Number.parseInt(query.page, 10);
  const requestedLimit = Number.parseInt(query.limit, 10);
  const page = Number.isInteger(requestedPage) && requestedPage > 0
    ? Math.min(requestedPage, 1_000)
    : 1;
  const limit = Number.isInteger(requestedLimit) && requestedLimit > 0
    ? Math.min(requestedLimit, MAX_SEARCH_PAGE_SIZE)
    : DEFAULT_SEARCH_PAGE_SIZE;

  return { page, limit, skip: (page - 1) * limit };
};

export const getSearchTerm = (value) =>
  typeof value === "string"
    ? value.trim().slice(0, MAX_SEARCH_LENGTH)
    : "";
