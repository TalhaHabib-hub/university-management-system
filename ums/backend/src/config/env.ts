import { setServers } from 'node:dns';
setServers(['1.1.1.1', '1.0.0.1']);
import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
const e = process.env;
const num = (v: string | undefined, d: number) => (v && !isNaN(+v) ? +v : d);
export const env = {
  nodeEnv: e.NODE_ENV || "development",
  port: num(e.PORT, 5000),
  mongoUri: e.MONGODB_URI || "",
  clientUrl: e.CLIENT_URL || "http://localhost:5173",
  jwtAccessSecret: e.JWT_ACCESS_SECRET || "",
  jwtRefreshSecret: e.JWT_REFRESH_SECRET || "",
  accessTtl: e.ACCESS_TOKEN_TTL || "15m",
  refreshTtlDays: num(e.REFRESH_TOKEN_TTL_DAYS, 7),
  uni: {
    name: e.UNIVERSITY_NAME || "[YOUR_UNIVERSITY_NAME]",
    logo: e.UNIVERSITY_LOGO || "",
    address: e.UNIVERSITY_ADDRESS || "[YOUR_ADDRESS]",
    email: e.UNIVERSITY_EMAIL || "",
  },
  smtp: {
    host: e.SMTP_HOST || "",
    port: num(e.SMTP_PORT, 587),
    user: e.SMTP_USER || "",
    pass: e.SMTP_PASS || "",
    from: e.SMTP_FROM || e.UNIVERSITY_EMAIL || "",
  },
  payment: {
    gateway: e.PAYMENT_GATEWAY || "",
    key: e.PAYMENT_API_KEY || "",
    secret: e.PAYMENT_API_SECRET || "",
  },
  storage: {
    driver: e.STORAGE_DRIVER || "local",
    uploadDir: e.UPLOAD_DIR || path.resolve(__dirname, "../../uploads"),
    maxMb: num(e.MAX_UPLOAD_MB, 5),
  },
  seedDemo: (e.SEED_DEMO || "false") === "true",
};
export function assertSecrets() {
  const missing: string[] = [];
  if (!env.mongoUri) missing.push("MONGODB_URI");
  if (env.jwtAccessSecret.length < 32)
    missing.push("JWT_ACCESS_SECRET (>=32 chars)");
  if (env.jwtRefreshSecret.length < 32)
    missing.push("JWT_REFRESH_SECRET (>=32 chars)");
  if (missing.length)
    throw new Error(
      "Missing required configuration: " +
        missing.join(", ") +
        ". See .env.example",
    );
}
