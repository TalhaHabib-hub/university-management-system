import { Request, Response, NextFunction } from "express";
import rateLimit from "express-rate-limit";
import { AppError } from "../utils/errors";
import { ZodError } from "zod";
// Strip MongoDB operator injection ($ keys and dotted keys) from request payloads.
function clean(v: any): any {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === "object" && !(v instanceof Date)) {
    const o: any = {};
    for (const k of Object.keys(v)) {
      if (k.startsWith("$") || k.includes(".")) continue;
      o[k] = clean(v[k]);
    }
    return o;
  }
  if (typeof v === "string")
    return v.replace(/<\s*script/gi, "&lt;script").replace(/javascript:/gi, "");
  return v;
}
export function sanitize(req: Request, _res: Response, next: NextFunction) {
  if (req.body) req.body = clean(req.body);
  if (req.query) {
    const q = clean({ ...req.query });
    Object.defineProperty(req, "query", {
      value: q,
      writable: true,
      configurable: true,
    });
  }
  next();
}
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit:
    process.env.NODE_ENV === "test"
      ? 100000
      : Number(process.env.RATE_LIMIT_MAX || 3000),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests, please try again later",
  },
});
// Counts only failed attempts so normal use is never throttled, while brute force is.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  skipSuccessfulRequests: true,
  limit: process.env.NODE_ENV === "test" ? 100000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts, please try again later",
  },
});
export function notFoundHandler(
  _req: Request,
  _res: Response,
  next: NextFunction,
) {
  next(new AppError(404, "Route not found"));
}
export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  let status = 500,
    message = "Internal server error",
    details: any;
  if (err instanceof AppError) {
    status = err.status;
    message = err.message;
    details = err.details;
  } else if (err instanceof ZodError) {
    status = 400;
    message = "Validation failed";
    details = err.issues.map((i) => ({
      path: i.path.join("."),
      message: i.message,
    }));
  } else if (err?.name === "ValidationError") {
    status = 400;
    message = "Validation failed";
    details = Object.values(err.errors || {}).map((e: any) => ({
      path: e.path,
      message: e.message,
    }));
  } else if (err?.name === "CastError") {
    status = 400;
    message = `Invalid value for ${err.path}`;
  } else if (err?.code === 11000) {
    status = 409;
    message =
      "Duplicate value: " +
      Object.keys(err.keyValue || {}).join(", ") +
      " already exists";
  } else if (err?.code === "LIMIT_FILE_SIZE") {
    status = 413;
    message = "File too large";
  }
  if (status === 500) console.error(err);
  res
    .status(status)
    .json({ success: false, message, ...(details ? { details } : {}) });
}

export const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === "test" ? 100000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests, please try again later",
  },
});
