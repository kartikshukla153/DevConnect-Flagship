const requiredEnv = ["MONGO_URI", "JWT_SECRET"];

const optionalEnv = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  "OPENROUTER_API_KEY",
];

const cloudinaryEnv = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
];

const normalizeOrigin = (value) => value.trim().replace(/\/$/, "");

export function validateEnvironment(env = process.env) {
  const missingRequired = requiredEnv.filter(
    (key) => typeof env[key] !== "string" || !env[key].trim()
  );

  if (missingRequired.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingRequired.join(", ")}`
    );
  }

  if (env.JWT_SECRET.trim().length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters.");
  }

  const configuredCloudinary = cloudinaryEnv.filter(
    (key) => Boolean(env[key]?.trim())
  );

  if (
    configuredCloudinary.length > 0 &&
    configuredCloudinary.length !== cloudinaryEnv.length
  ) {
    const missing = cloudinaryEnv.filter((key) => !env[key]?.trim());
    throw new Error(
      `Cloudinary configuration is incomplete. Missing: ${missing.join(", ")}`
    );
  }

  if (env.PORT !== undefined) {
    const port = Number(env.PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("PORT must be an integer between 1 and 65535.");
    }
  }

  for (const key of ["AI_USER_LIMIT_PER_MINUTE", "AI_USER_LIMIT_PER_DAY"]) {
    if (env[key] !== undefined) {
      const limit = Number(env[key]);
      if (!Number.isInteger(limit) || limit < 1) {
        throw new Error(`${key} must be a positive integer.`);
      }
    }
  }

  if (env.NODE_ENV === "production") {
    const rawOrigins = env.CORS_ORIGINS || env.FRONTEND_URL;

    if (!rawOrigins?.trim()) {
      throw new Error(
        "Production requires CORS_ORIGINS or FRONTEND_URL to be configured."
      );
    }

    const origins = rawOrigins
      .split(",")
      .map(normalizeOrigin)
      .filter(Boolean);

    if (origins.length === 0) {
      throw new Error("Production requires at least one valid CORS origin.");
    }

    for (const origin of origins) {
      if (origin === "*") {
        throw new Error(
          "Production CORS origins must be exact HTTPS origins; wildcard origins are not allowed."
        );
      }

      let parsed;

      try {
        parsed = new URL(origin);
      } catch {
        throw new Error(`Invalid production CORS origin: ${origin}`);
      }

      if (
        parsed.protocol !== "https:" ||
        parsed.origin !== origin ||
        ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname) ||
        parsed.hostname.endsWith(".localhost")
      ) {
        throw new Error(
          `Production CORS origins must be exact HTTPS origins: ${origin}`
        );
      }
    }
  }

  const missingOptional = optionalEnv.filter(
    (key) => !env[key]?.trim()
  );

  if (missingOptional.length > 0) {
    console.warn(
      `Optional integrations not configured: ${missingOptional.join(", ")}`
    );
  }

  return true;
}

export function getEnv(key, fallback = undefined) {
  const value = process.env[key];

  if (value !== undefined && value !== "") {
    return value;
  }

  return fallback;
}
