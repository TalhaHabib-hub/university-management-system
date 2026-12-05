import bcrypt from "bcryptjs";
import { User, RefreshToken } from "../models";
import { env } from "../config/env";
import { signAccess } from "../middleware/auth";
import { bad, unauth } from "../utils/errors";
import { randomToken, sha256 } from "../utils/crypto";
import { sendMail } from "./mail";

const MAX_FAILS = 5,
  LOCK_MIN = 15;
export const hash = (p: string) => bcrypt.hash(p, 12);
async function issue(user: any, meta: { ip?: string; ua?: string }) {
  const raw = randomToken(48);
  await RefreshToken.create({
    user: user._id,
    tokenHash: sha256(raw),
    expiresAt: new Date(Date.now() + env.refreshTtlDays * 864e5),
    ip: meta.ip,
    userAgent: meta.ua,
  });
  return {
    accessToken: signAccess({ id: String(user._id), role: user.role }),
    refreshToken: raw,
  };
}
export const publicUser = (u: any) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
  phone: u.phone,
  avatar: u.avatar,
  theme: u.theme,
  emailVerified: u.emailVerified,
  demo: !!u.demo,
});
export async function login(email: string, password: string, meta: any) {
  const user: any = await User.findOne({ email: email.toLowerCase() }).select(
    "+passwordHash",
  );
  const generic = unauth("Invalid email or password");
  if (!user) {
    await bcrypt.compare(
      password,
      "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali",
    );
    throw generic;
  }
  if (user.lockUntil && user.lockUntil > new Date())
    throw unauth(
      "Account temporarily locked due to repeated failed logins. Try again later.",
    );
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    user.failedLogins = (user.failedLogins || 0) + 1;
    if (user.failedLogins >= MAX_FAILS) {
      user.lockUntil = new Date(Date.now() + LOCK_MIN * 60000);
      user.failedLogins = 0;
    }
    await user.save();
    throw generic;
  }
  if (!user.active)
    throw unauth(
      "Your account has been deactivated. Contact the administrator.",
    );
  user.failedLogins = 0;
  user.lockUntil = undefined;
  user.lastLogin = new Date();
  await user.save();
  return {
    user: publicUser(user),
    ...(await issue(user, meta)),
    rawUser: user,
  };
}
export async function register(d: {
  name: string;
  email: string;
  password: string;
  phone?: string;
}) {
  if (await User.exists({ email: d.email.toLowerCase() }))
    throw bad("Email already registered");
  const token = randomToken(24);
  const user: any = await User.create({
    name: d.name,
    email: d.email,
    phone: d.phone,
    role: "student",
    passwordHash: await hash(d.password),
    emailVerifyToken: sha256(token),
  });
  await sendMail(
    user.email,
    `Verify your ${env.uni.name} account`,
    `Verify your email: ${env.clientUrl}/verify-email?token=${token}`,
  );
  return {
    user,
    verifyToken: env.nodeEnv === "production" ? undefined : token,
  };
}
export async function verifyEmail(token: string) {
  const u: any = await User.findOne({ emailVerifyToken: sha256(token) }).select(
    "+emailVerifyToken",
  );
  if (!u) throw bad("Invalid or expired verification token");
  u.emailVerified = true;
  u.emailVerifyToken = undefined;
  await u.save();
  return u;
}
export async function refresh(raw: string, meta: any) {
  const rec: any = await RefreshToken.findOne({ tokenHash: sha256(raw) });
  if (!rec) throw unauth("Invalid refresh token");
  if (rec.revoked) {
    await RefreshToken.updateMany({ user: rec.user }, { revoked: true });
    throw unauth("Refresh token reuse detected; all sessions revoked");
  }
  if (rec.expiresAt < new Date())
    throw unauth("Session expired, please log in again");
  const user: any = await User.findById(rec.user);
  if (!user || !user.active) throw unauth("Account deactivated");
  rec.revoked = true;
  await rec.save();
  const t = await issue(user, meta);
  rec.replacedBy = sha256(t.refreshToken);
  await rec.save();
  return { user: publicUser(user), ...t };
}
export async function logout(raw?: string) {
  if (raw)
    await RefreshToken.updateOne({ tokenHash: sha256(raw) }, { revoked: true });
}
export async function forgot(email: string) {
  const u: any = await User.findOne({ email: email.toLowerCase() });
  if (!u) return {};
  const token = randomToken(24);
  u.resetToken = sha256(token);
  u.resetExpires = new Date(Date.now() + 3600e3);
  await u.save();
  await sendMail(
    u.email,
    "Password reset",
    `Reset your password (valid 1 hour): ${env.clientUrl}/reset-password?token=${token}`,
  );
  return { token: env.nodeEnv === "production" ? undefined : token };
}
export async function reset(token: string, password: string) {
  const u: any = await User.findOne({
    resetToken: sha256(token),
    resetExpires: { $gt: new Date() },
  }).select("+resetToken +resetExpires");
  if (!u) throw bad("Invalid or expired reset token");
  u.passwordHash = await hash(password);
  u.resetToken = undefined;
  u.resetExpires = undefined;
  u.failedLogins = 0;
  u.lockUntil = undefined;
  await u.save();
  await RefreshToken.updateMany({ user: u._id }, { revoked: true });
}
export async function changePassword(
  userId: string,
  current: string,
  next: string,
) {
  const u: any = await User.findById(userId).select("+passwordHash");
  if (!u || !(await bcrypt.compare(current, u.passwordHash)))
    throw bad("Current password is incorrect");
  u.passwordHash = await hash(next);
  await u.save();
  await RefreshToken.updateMany({ user: u._id }, { revoked: true });
}
