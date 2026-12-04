const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
const fallbackApiUrl = import.meta.env.DEV
  ? "http://localhost:5000/api"
  : "/api";

const normalizedApiUrl = (configuredApiUrl || fallbackApiUrl).replace(/\/+$/, "");

export const API_BASE_URL = normalizedApiUrl.endsWith("/api")
  ? normalizedApiUrl
  : `${normalizedApiUrl}/api`;

const configuredSocketUrl = import.meta.env.VITE_SOCKET_URL?.trim();

export const SOCKET_URL =
  configuredSocketUrl ||
  (API_BASE_URL.startsWith("http://") || API_BASE_URL.startsWith("https://")
    ? API_BASE_URL.replace(/\/api$/, "")
    : undefined);
