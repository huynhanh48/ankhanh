import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "../errors/app-error.js";
import { logger } from "../logger/logger.js";

export const errorHandler: ErrorRequestHandler = (error, request, response, _next) => {
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0]?.message;
    return void response.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: firstIssue && firstIssue !== "Required" ? firstIssue : "Request validation failed",
        details: error.flatten(),
      },
    });
  }
  const known = error instanceof AppError;
  const status = known ? error.statusCode : 500;
  if (!known || status >= 500) logger.error({ err: error, requestId: request.id }, "Unhandled request error");
  response.status(status).json({ error: { code: known ? error.code : "INTERNAL_ERROR", message: known ? error.message : "An unexpected error occurred", ...(known && error.details !== undefined ? { details: error.details } : {}) }, requestId: request.id });
};
