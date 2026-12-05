import {
  LeaveRequest,
  Teacher,
  Employee,
  Payroll,
  User,
  Department,
  ApprovalRequest,
} from "../models";
import { bad, forbid, notFound } from "../utils/errors";
import { notify, notifyRole } from "./notify";

export const countDays = (s: Date, e: Date) =>
  Math.floor((+new Date(e) - +new Date(s)) / 864e5) + 1;
async function profileOf(userId: string) {
  const t: any = await Teacher.findOne({ user: userId });
  if (t) return { kind: "teacher" as const, doc: t, department: t.department };
  const e: any = await Employee.findOne({ user: userId });
  if (e) return { kind: "employee" as const, doc: e, department: e.department };
  return null;
}
export async function createLeave(auth: any, d: any) {
  const days = countDays(d.startDate, d.endDate);
  if (days < 1) throw bad("End date must not be before start date");
  const p = await profileOf(auth.id);
  if (
    ["annual", "casual"].includes(d.type) &&
    p &&
    (p.doc.leaveBalance ?? 0) < days
  )
    throw bad(`Insufficient leave balance (${p.doc.leaveBalance} days left)`);
  const clash = await LeaveRequest.exists({
    applicant: auth.id,
    status: { $in: ["pending", "approved"] },
    startDate: { $lte: d.endDate },
    endDate: { $gte: d.startDate },
  });
  if (clash)
    throw bad("You already have a leave request overlapping these dates");
  const l: any = await LeaveRequest.create({
    ...d,
    days,
    applicant: auth.id,
    applicantRole: auth.role,
    department: p?.department,
  });
  if (auth.role === "hod")
    await notifyRole(["principal"], {
      title: "Leave request",
      body: `${auth.name} requested ${days} day(s).`,
      kind: "leave",
      link: "/leave",
    });
  else {
    const { Department: D } = await import("../models");
    const dep: any = p?.department
      ? await D.findById(p.department).populate({
          path: "head",
          select: "user",
        })
      : null;
    const hod = dep?.head?.user;
    if (hod)
      await notify([hod], {
        title: "Leave request",
        body: `${auth.name} requested ${days} day(s).`,
        kind: "leave",
        link: "/leave",
      });
    await notifyRole(["hr"], {
      title: "Leave request",
      body: `${auth.name} requested ${days} day(s).`,
      kind: "leave",
      link: "/leave",
    });
  }
  return l;
}
/** Who may decide: HOD→own department teachers; Principal→HODs; HR/Super Admin→any. */
export function mayDecide(auth: any, l: any): boolean {
  if (auth.role === "super_admin" || auth.role === "hr")
    return String(l.applicant) !== auth.id;
  if (auth.role === "principal") return l.applicantRole === "hod";
  if (auth.role === "hod")
    return (
      l.applicantRole === "teacher" &&
      String(l.department) === String(auth.departmentId) &&
      String(l.applicant) !== auth.id
    );
  return false;
}
export async function decideLeave(
  auth: any,
  id: string,
  approve: boolean,
  note?: string,
) {
  const l: any = await LeaveRequest.findById(id);
  if (!l) throw notFound("Leave request not found");
  if (l.status !== "pending") throw bad(`Request already ${l.status}`);
  if (!mayDecide(auth, l))
    throw forbid("You are not authorised to decide this leave request");
  if (approve && ["annual", "casual"].includes(l.type)) {
    const p = await profileOf(String(l.applicant));
    if (p) {
      const Model: any = p.kind === "teacher" ? Teacher : Employee;
      const upd = await Model.findOneAndUpdate(
        { _id: p.doc._id, leaveBalance: { $gte: l.days } },
        { $inc: { leaveBalance: -l.days } },
      );
      if (!upd) throw bad("Applicant no longer has sufficient leave balance");
    }
  }
  l.status = approve ? "approved" : "rejected";
  l.decidedBy = auth.id;
  l.decisionNote = note;
  l.decidedAt = new Date();
  await l.save();
  await notify([l.applicant], {
    title: `Leave ${l.status}`,
    body: note || `Your ${l.type} leave (${l.days} days) was ${l.status}.`,
    kind: "leave",
    email: true,
  });
  return l;
}
export async function generatePayroll(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw bad("Month must be YYYY-MM");
  const [y, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1)),
    end = new Date(Date.UTC(y, m, 0));
  const unpaid: any[] = await LeaveRequest.find({
    type: "unpaid",
    status: "approved",
    startDate: { $lte: end },
    endDate: { $gte: start },
  }).lean();
  const unpaidDays = (userId: any) =>
    unpaid
      .filter((l) => String(l.applicant) === String(userId))
      .reduce(
        (s, l) =>
          s +
          Math.max(
            0,
            Math.min(+end, +new Date(l.endDate)) / 864e5 -
              Math.max(+start, +new Date(l.startDate)) / 864e5 +
              1,
          ),
        0,
      );
  let created = 0,
    skipped = 0;
  for (const e of (await Employee.find({ status: "active" })) as any[]) {
    if (await Payroll.exists({ employee: e._id, month })) {
      skipped++;
      continue;
    }
    const ul = Math.round((e.baseSalary / 30) * unpaidDays(e.user) * 100) / 100;
    await Payroll.create({
      employee: e._id,
      month,
      base: e.baseSalary,
      allowances: e.allowances,
      deductions: e.deductions,
      unpaidLeaveDeduction: ul,
      net:
        Math.round((e.baseSalary + e.allowances - e.deductions - ul) * 100) /
        100,
    });
    created++;
  }
  return { created, skipped };
}
export async function decideApproval(
  auth: any,
  id: string,
  approve: boolean,
  note?: string,
) {
  const a: any = await ApprovalRequest.findById(id);
  if (!a) throw notFound("Request not found");
  if (a.status !== "pending") throw bad(`Request already ${a.status}`);
  a.status = approve ? "approved" : "rejected";
  a.decidedBy = auth.id;
  a.decisionNote = note;
  a.decidedAt = new Date();
  await a.save();
  await notify([a.requestedBy], {
    title: `Request ${a.status}`,
    body: `${a.title}${note ? ": " + note : ""}`,
    kind: "approval",
  });
  return a;
}
