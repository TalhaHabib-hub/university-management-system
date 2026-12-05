import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { unauth, forbid } from "../utils/errors";
import { User, Student, Teacher, Parent, Role } from "../models";
import { can } from "./rbac";

export interface AuthCtx {
  id: string;
  role: Role;
  name: string;
  email: string;
  studentId?: string;
  teacherId?: string;
  parentId?: string;
  departmentId?: string;
  childIds?: string[];
}
declare global {
  namespace Express {
    interface Request {
      auth?: AuthCtx;
    }
  }
}

export const signAccess = (u: { id: string; role: string }) =>
  jwt.sign({ sub: u.id, role: u.role }, env.jwtAccessSecret, {
    expiresIn: env.accessTtl as any,
  });

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  if (req.auth) return next();
  try {
    const h = req.headers.authorization;
    if (!h?.startsWith("Bearer ")) throw unauth();
    let payload: any;
    try {
      payload = jwt.verify(h.slice(7), env.jwtAccessSecret);
    } catch {
      throw unauth("Session expired or token invalid");
    }
    const user: any = await User.findById(payload.sub).lean();
    if (!user || !user.active)
      throw unauth("Account is deactivated or does not exist");
    const ctx: AuthCtx = {
      id: String(user._id),
      role: user.role,
      name: user.name,
      email: user.email,
    };
    if (user.role === "student") {
      const s: any = await Student.findOne({ user: user._id })
        .select("_id department program")
        .lean();
      if (s) {
        ctx.studentId = String(s._id);
      }
    }
    if (user.role === "teacher" || user.role === "hod") {
      const t: any = await Teacher.findOne({ user: user._id })
        .select("_id department")
        .lean();
      if (t) {
        ctx.teacherId = String(t._id);
        ctx.departmentId = String(t.department);
      }
    }
    if (user.role === "parent") {
      const p: any = await Parent.findOne({ user: user._id })
        .select("_id children")
        .lean();
      if (p) {
        ctx.parentId = String(p._id);
        ctx.childIds = (p.children || []).map(String);
      }
    }
    req.auth = ctx;
    next();
  } catch (e) {
    next(e);
  }
}
export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(unauth());
    if (req.auth.role !== "super_admin" && !roles.includes(req.auth.role))
      return next(forbid());
    next();
  };
export const requirePerm =
  (resource: string, action: "read" | "create" | "update" | "delete") =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(unauth());
    if (!can(req.auth.role, resource, action))
      return next(
        forbid(`Role "${req.auth.role}" cannot ${action} ${resource}`),
      );
    next();
  };
