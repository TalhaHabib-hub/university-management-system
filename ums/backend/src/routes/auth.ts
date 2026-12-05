import { Router } from "express";
import { ah, ok } from "../utils/async";
import * as A from "../services/auth.service";
import { authenticate } from "../middleware/auth";
import { rolePermissions } from "../middleware/rbac";
import {
  loginSchema,
  registerSchema,
  forgotSchema,
  resetSchema,
  changePwSchema,
} from "../validators";
import { authLimiter, refreshLimiter } from "../middleware/security";
import { audit } from "../middleware/audit";
import { env } from "../config/env";
import { User } from "../models";

export const authRouter = Router();
const COOKIE = "ums_rt";
const setCookie = (res: any, t: string) =>
  res.cookie(COOKIE, t, {
    httpOnly: true,
    sameSite: "strict",
    secure: env.nodeEnv === "production",
    maxAge: env.refreshTtlDays * 864e5,
    path: "/api/auth",
  });
const meta = (req: any) => ({ ip: req.ip, ua: req.headers["user-agent"] });

authRouter.post(
  "/login",
  authLimiter,
  ah(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const r = await A.login(email, password, meta(req));
    setCookie(res, r.refreshToken);
    audit("LOGIN", req, undefined, r.rawUser);
    ok(res, {
      user: r.user,
      accessToken: r.accessToken,
      permissions: rolePermissions(r.user.role as any),
    });
  }),
);
authRouter.post(
  "/register",
  authLimiter,
  ah(async (req, res) => {
    const d = registerSchema.parse(req.body);
    const r = await A.register(d);
    ok(
      res,
      {
        user: A.publicUser(r.user),
        verifyToken: r.verifyToken,
        message: "Registered. Check your email to verify your account.",
      },
      undefined,
      201,
    );
  }),
);
authRouter.post(
  "/verify-email",
  authLimiter,
  ah(async (req, res) => {
    await A.verifyEmail(String(req.body.token || ""));
    ok(res, { message: "Email verified" });
  }),
);
authRouter.post(
  "/refresh",
  refreshLimiter,
  ah(async (req, res) => {
    const raw = req.cookies?.[COOKIE] || req.body?.refreshToken;
    if (!raw)
      return res
        .status(401)
        .json({ success: false, message: "No refresh token" });
    const r = await A.refresh(raw, meta(req));
    setCookie(res, r.refreshToken);
    ok(res, {
      user: r.user,
      accessToken: r.accessToken,
      permissions: rolePermissions(r.user.role as any),
    });
  }),
);
authRouter.post(
  "/logout",
  ah(async (req, res) => {
    await A.logout(req.cookies?.[COOKIE] || req.body?.refreshToken);
    res.clearCookie(COOKIE, { path: "/api/auth" });
    ok(res, { message: "Logged out" });
  }),
);
authRouter.post(
  "/forgot-password",
  authLimiter,
  ah(async (req, res) => {
    const { email } = forgotSchema.parse(req.body);
    const r = await A.forgot(email);
    ok(res, {
      message: "If that email exists, a reset link has been sent.",
      resetToken: r.token,
    });
  }),
);
authRouter.post(
  "/reset-password",
  authLimiter,
  ah(async (req, res) => {
    const { token, password } = resetSchema.parse(req.body);
    await A.reset(token, password);
    ok(res, { message: "Password updated. Please log in." });
  }),
);
authRouter.post(
  "/change-password",
  authenticate,
  ah(async (req, res) => {
    const d = changePwSchema.parse(req.body);
    await A.changePassword(req.auth!.id, d.currentPassword, d.newPassword);
    ok(res, { message: "Password changed. Please log in again." });
  }),
);
authRouter.get(
  "/me",
  authenticate,
  ah(async (req, res) => {
    const u: any = await User.findById(req.auth!.id).lean();
    ok(res, {
      user: A.publicUser(u),
      permissions: rolePermissions(req.auth!.role),
      profile: {
        studentId: req.auth!.studentId,
        teacherId: req.auth!.teacherId,
        parentId: req.auth!.parentId,
        departmentId: req.auth!.departmentId,
      },
    });
  }),
);
authRouter.patch(
  "/me",
  authenticate,
  ah(async (req, res) => {
    const patch: any = {};
    for (const k of ["name", "phone", "theme", "avatar"])
      if (req.body[k] !== undefined) patch[k] = req.body[k];
    const u: any = await User.findByIdAndUpdate(req.auth!.id, patch, {
      returnDocument: "after",
      runValidators: true,
    });
    ok(res, { user: A.publicUser(u) });
  }),
);
