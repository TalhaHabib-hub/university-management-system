import crypto from "crypto";
export const randomToken = (n = 32) => crypto.randomBytes(n).toString("hex");
export const sha256 = (s: string) =>
  crypto.createHash("sha256").update(s).digest("hex");
