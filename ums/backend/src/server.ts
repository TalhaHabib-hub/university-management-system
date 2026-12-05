import http from "http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { env, assertSecrets } from "./config/env";
import { createApp } from "./app";
import { setIO } from "./services/notify";

async function main() {
  assertSecrets();
  await mongoose.connect(env.mongoUri);
  console.log("MongoDB connected");
  const app = createApp();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: env.clientUrl.split(",").map((s) => s.trim()),
      credentials: true,
    },
  });
  io.use((socket, next) => {
    try {
      const p: any = jwt.verify(
        String(socket.handshake.auth?.token || ""),
        env.jwtAccessSecret,
      );
      (socket as any).userId = p.sub;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });
  io.on("connection", (s) => {
    s.join(`user:${(s as any).userId}`);
  });
  setIO(io);
  server.listen(env.port, () =>
    console.log(`UMS API listening on :${env.port} (docs at /api/docs)`),
  );
  const stop = () => {
    server.close();
    mongoose.disconnect().finally(() => process.exit(0));
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
