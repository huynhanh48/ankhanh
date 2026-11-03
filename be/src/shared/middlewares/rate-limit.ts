import rateLimit from "express-rate-limit";
import type { Request } from "express";

const skip = () => process.env.NODE_ENV === "test";
const handler = (request: Request, response: import("express").Response) => {
  response.status(429).json({
    error: { code: "RATE_LIMITED", message: "Too many requests; retry later" },
    requestId: request.id,
  });
};

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip,
  handler,
});

export const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip,
  handler,
});

export const inquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip,
  handler,
});

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip,
  handler,
});
