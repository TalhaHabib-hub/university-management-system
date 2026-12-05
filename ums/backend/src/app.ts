import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import compression from "compression";
import { env } from "./config/env";
import {
  sanitize,
  apiLimiter,
  notFoundHandler,
  errorHandler,
} from "./middleware/security";
import { auditMiddleware } from "./middleware/audit";
import { authenticate } from "./middleware/auth";
import { authRouter } from "./routes/auth";
import { actions } from "./routes/actions";
import { resources } from "./routes/resources";
import { filesRouter } from "./routes/files";
import { docsRouter } from "./routes/docs";
import path from "path";
import fs from "fs";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:"],
        },
      },
    }),
  );
  app.use(
    cors({
      origin: env.clientUrl.split(",").map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(sanitize);
  app.get("/api/health", (_req, res) =>
    res.json({
      success: true,
      data: { status: "ok", time: new Date().toISOString() },
    }),
  );
  app.use("/api/docs", docsRouter);
  app.use("/api", apiLimiter);
  app.use("/api/auth", authRouter);
  app.use(
    "/api",
    (req, res, next) =>
      authenticate(req, res, (err) => {
        if (!err) return next();
        next(err);
      }),
    auditMiddleware,
  );
  app.use("/api/files", filesRouter);
  app.use("/api", actions);
  app.use("/api", resources);
  // Optional single-process deployment: serve the built frontend from the API (SERVE_FRONTEND=true).
  const dist = path.resolve(__dirname, "../../frontend/dist");
  if (process.env.SERVE_FRONTEND === "true" && fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^\/(?!api\/).*/, (_req, res) =>
      res.sendFile(path.join(dist, "index.html")),
    );
  }
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
