import { Server } from "socket.io";
import { Notification, User } from "../models";
import { sendMail } from "./mail";
let io: Server | null = null;
export const setIO = (s: Server) => {
  io = s;
};
export interface NotifyInput {
  title: string;
  body?: string;
  kind?: string;
  link?: string;
  email?: boolean;
}
export async function notify(userIds: any[], n: NotifyInput) {
  const ids = [...new Set(userIds.filter(Boolean).map(String))];
  if (!ids.length) return [];
  const docs = await Notification.insertMany(
    ids.map((u) => ({
      user: u,
      title: n.title,
      body: n.body,
      kind: n.kind || "info",
      link: n.link,
    })),
  );
  docs.forEach((d: any) =>
    io?.to(`user:${d.user}`).emit("notification", d.toObject()),
  );
  if (n.email) {
    const users: any[] = await User.find({ _id: { $in: ids } })
      .select("email")
      .lean();
    users.forEach((u) => sendMail(u.email, n.title, n.body || n.title));
  }
  return docs;
}
export async function notifyRole(roles: string[], n: NotifyInput) {
  const users: any[] = await User.find({ role: { $in: roles }, active: true })
    .select("_id")
    .lean();
  return notify(
    users.map((u) => u._id),
    n,
  );
}
