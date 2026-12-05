import { Request, Response, NextFunction } from "express";
import { AuditLog } from "../models";
// Logs every state-changing request (and auth events) after the response is sent.
export function auditMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  res.on("finish", () => {
    const body = { ...(req.body || {}) };
    for (const k of [
      "password",
      "newPassword",
      "currentPassword",
      "token",
      "refreshToken",
    ])
      if (k in body) body[k] = "***";
    const seg = req.originalUrl
      .split("?")[0]
      .replace(/^\/api\//, "")
      .split("/");
    AuditLog.create({
      user: req.auth?.id,
      role: req.auth?.role,
      action: `${req.method} ${seg.slice(0, 2).join("/")}`,
      resource: seg[0],
      resourceId: seg[1],
      method: req.method,
      path: req.originalUrl.split("?")[0],
      status: res.statusCode,
      ip: req.ip,
      meta: res.statusCode >= 400 ? undefined : { body },
    }).catch(() => undefined);
  });
  next();
}
export const audit = (action: string, req: Request, meta?: any, user?: any) =>
  AuditLog.create({
    user: user?._id || req.auth?.id,
    role: user?.role || req.auth?.role,
    action,
    ip: req.ip,
    meta,
  }).catch(() => undefined);
