const notFound = (req, res, next) => {
  const error = new Error(
    `Route not found: ${req.method} ${req.originalUrl}`
  );

  error.statusCode = 404;
  next(error);
};

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = Number(err.statusCode || err.status);

  if (!Number.isInteger(statusCode) || statusCode < 400 || statusCode > 599) {
    statusCode = 500;
  }

  let safeMessage = err.publicMessage || err.message || "Request failed";

  if (err.name === "ValidationError" || err.name === "CastError") {
    statusCode = 400;
    safeMessage = "Invalid request data";
  } else if (err.code === 11000) {
    statusCode = 409;
    safeMessage = "A record with these details already exists";
  } else if (err.code === "LIMIT_FILE_SIZE") {
    statusCode = 413;
    safeMessage = "Uploaded file is too large";
  } else if (err.code === "LIMIT_UNEXPECTED_FILE") {
    statusCode = 400;
    safeMessage = "Unexpected upload field";
  }

  console.error("API ERROR:", {
    method: req.method,
    path: req.path,
    statusCode,
    name: err.name,
    code: err.code,
  });

  if (statusCode >= 500) {
    safeMessage = "Internal server error";
  }

  return res.status(statusCode).json({
    success: false,
    message: safeMessage,
  });
};

export { notFound, errorHandler };
