import test from "node:test";
import assert from "node:assert/strict";
import { errorHandler } from "../src/middleware/errorHandler.js";

const invokeErrorHandler = (error) => {
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  errorHandler(
    error,
    { method: "GET", path: "/test" },
    response,
    () => {}
  );

  return response;
};

test("maps Mongoose validation errors to a safe 400 response", () => {
  const response = invokeErrorHandler({
    name: "ValidationError",
    message: "private model detail",
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.message, "Invalid request data");
});

test("maps duplicate-key errors to 409", () => {
  const response = invokeErrorHandler({
    code: 11000,
    message: "duplicate key details",
  });

  assert.equal(response.statusCode, 409);
  assert.equal(
    response.body.message,
    "A record with these details already exists"
  );
});

test("does not expose internal server error messages", () => {
  const response = invokeErrorHandler({
    statusCode: 500,
    message: "database password or internal stack detail",
  });

  assert.equal(response.statusCode, 500);
  assert.equal(response.body.message, "Internal server error");
});

test("preserves explicit safe client errors", () => {
  const response = invokeErrorHandler({
    statusCode: 403,
    publicMessage: "Project access denied",
    message: "internal detail",
  });

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.message, "Project access denied");
});
