import { HostelRoom, HostelApplication, Student } from "../models";
import { getPolicy } from "../config/policy";
import { bad, conflict, notFound } from "../utils/errors";
import { notify } from "./notify";

export async function apply(
  studentId: string,
  d: { preferredHostel?: string; reason?: string },
) {
  if (
    await HostelApplication.exists({
      student: studentId,
      status: { $in: ["pending", "allocated"] },
    })
  )
    throw conflict("You already have a pending or active hostel application");
  return HostelApplication.create({ student: studentId, ...d });
}
export async function allocate(appId: string, roomId?: string, note?: string) {
  const policy = await getPolicy();
  const app: any = await HostelApplication.findById(appId);
  if (!app) throw notFound("Application not found");
  if (app.status !== "pending")
    throw bad(`Application is already ${app.status}`);
  const st: any = await Student.findById(app.student).populate("user", "name");
  if (!st) throw notFound("Student not found");
  const active = await HostelApplication.countDocuments({
    student: app.student,
    status: "allocated",
  });
  if (active >= policy.hostel.maxAllocationsPerStudent)
    throw bad("Student already has a hostel room");
  const genderOk = (r: any) =>
    r.gender === "any" ||
    !st.gender ||
    r.gender === String(st.gender).toLowerCase();
  let room: any;
  if (roomId) {
    room = await HostelRoom.findById(roomId);
    if (!room) throw notFound("Room not found");
    if (!genderOk(room))
      throw bad(`Room is restricted to ${room.gender} residents`);
  } else {
    const cands: any[] = await HostelRoom.find({
      status: "available",
      ...(app.preferredHostel ? { hostel: app.preferredHostel } : {}),
    }).sort({ hostel: 1, roomNo: 1 });
    room = cands.find((r) => r.occupied < r.capacity && genderOk(r));
    if (!room) throw conflict("No suitable room is available");
  }
  const upd: any = await HostelRoom.findOneAndUpdate(
    {
      _id: room._id,
      status: { $ne: "maintenance" },
      occupied: { $lt: room.capacity },
    },
    { $inc: { occupied: 1 } },
    { returnDocument: "after" },
  );
  if (!upd) throw conflict("Room is full or under maintenance");
  if (upd.occupied >= upd.capacity) {
    upd.status = "full";
    await upd.save();
  }
  app.status = "allocated";
  app.room = upd._id;
  app.allocatedAt = new Date();
  app.decisionNote = note;
  await app.save();
  await notify([st.user._id || st.user], {
    title: "Hostel room allocated",
    body: `${upd.hostel} room ${upd.roomNo}`,
    kind: "hostel",
  });
  return app;
}
export async function vacate(appId: string) {
  const app: any = await HostelApplication.findById(appId);
  if (!app || app.status !== "allocated")
    throw notFound("Active allocation not found");
  const room: any = await HostelRoom.findByIdAndUpdate(
    app.room,
    { $inc: { occupied: -1 } },
    { returnDocument: "after" },
  );
  if (room && room.status === "full" && room.occupied < room.capacity) {
    room.status = "available";
    await room.save();
  }
  app.status = "vacated";
  app.vacatedAt = new Date();
  await app.save();
  return app;
}
export async function reject(appId: string, note?: string) {
  const app: any = await HostelApplication.findById(appId);
  if (!app || app.status !== "pending")
    throw bad("Only pending applications can be rejected");
  app.status = "rejected";
  app.decisionNote = note;
  await app.save();
  const st: any = await Student.findById(app.student).select("user");
  if (st)
    await notify([st.user], {
      title: "Hostel application rejected",
      body: note,
      kind: "hostel",
    });
  return app;
}
