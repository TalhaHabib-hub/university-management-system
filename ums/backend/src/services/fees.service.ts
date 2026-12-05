import {
  Invoice,
  Payment,
  FeeStructure,
  Student,
  Scholarship,
  Refund,
  Semester,
} from "../models";
import { getPolicy } from "../config/policy";
import { bad, conflict, notFound } from "../utils/errors";
import { notify } from "./notify";
import { env } from "../config/env";

const r2 = (n: number) => Math.round(n * 100) / 100;
export const outstanding = (inv: {
  total?: number;
  lateFee?: number;
  paid?: number;
}) => r2(Math.max(0, (inv.total || 0) - (inv.paid || 0)));
export function computeInvoice(
  items: { amount: number }[],
  award?: { percentOff?: number; amountOff?: number },
) {
  const gross = r2(items.reduce((s, i) => s + i.amount, 0));
  let discount = 0;
  if (award?.percentOff) discount += (gross * award.percentOff) / 100;
  if (award?.amountOff) discount += award.amountOff;
  discount = r2(Math.min(gross, discount));
  return { gross, discount, total: r2(gross - discount) };
}
const nextNo = async () =>
  `INV-${new Date().getFullYear()}-${String((await Invoice.countDocuments()) + 1).padStart(6, "0")}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

export async function awardedScholarship(studentId: any, semesterId: any) {
  const all: any[] = await Scholarship.find({ active: true }).lean();
  const sc = all.filter((x) =>
    (x.awards || []).some(
      (a: any) =>
        String(a.student) === String(studentId) &&
        a.status === "awarded" &&
        (!a.semester || String(a.semester) === String(semesterId)),
    ),
  );
  if (!sc.length) return null;
  return sc.sort((a, b) => (b.percentOff || 0) - (a.percentOff || 0))[0];
}
export async function generateInvoice(
  studentId: string,
  semesterId: string,
  feeStructureId?: string,
) {
  const policy = await getPolicy();
  const st: any = await Student.findById(studentId);
  if (!st) throw notFound("Student not found");
  const sem: any = await Semester.findById(semesterId);
  if (!sem) throw notFound("Semester not found");
  const fs: any = feeStructureId
    ? await FeeStructure.findById(feeStructureId)
    : (await FeeStructure.findOne({
        program: st.program,
        semesterNo: st.currentSemester,
        active: true,
      })) ||
      (await FeeStructure.findOne({ program: st.program, active: true })) ||
      (await FeeStructure.findOne({
        program: { $exists: false },
        active: true,
      }));
  if (!fs)
    throw bad(
      "No fee structure found for this student. Define one under Fee Structures.",
    );
  if (
    await Invoice.exists({
      student: studentId,
      semester: semesterId,
      feeStructure: fs._id,
      status: { $ne: "cancelled" },
    })
  )
    throw conflict(
      "An invoice for this student, semester and fee structure already exists",
    );
  const sch = await awardedScholarship(studentId, semesterId);
  const calc = computeInvoice(fs.items, sch || undefined);
  const inv: any = await Invoice.create({
    invoiceNo: await nextNo(),
    student: studentId,
    semester: semesterId,
    feeStructure: fs._id,
    items: fs.items,
    ...calc,
    scholarship: sch?._id,
    dueDate: new Date(Date.now() + policy.fees.dueDays * 864e5),
  });
  await notify([st.user], {
    title: "New fee invoice",
    body: `Invoice ${inv.invoiceNo} for ${policy.fees.currency} ${calc.total} is due ${inv.dueDate.toDateString()}.`,
    kind: "fee",
    link: "/student/fees",
  });
  return inv;
}
export async function generateBulk(opts: {
  semester: string;
  program?: string;
  semesterNo?: number;
}) {
  const q: any = { status: "active" };
  if (opts.program) q.program = opts.program;
  if (opts.semesterNo) q.currentSemester = opts.semesterNo;
  const sts: any[] = await Student.find(q).select("_id").lean();
  let created = 0;
  const errors: any[] = [];
  for (const s of sts) {
    try {
      await generateInvoice(String(s._id), opts.semester);
      created++;
    } catch (e: any) {
      errors.push({ student: String(s._id), message: e.message });
    }
  }
  return { created, skipped: errors.length, errors: errors.slice(0, 20) };
}
/** Mark invoices overdue and apply the late fee once. */
export async function refreshOverdue(filter: any = {}) {
  const policy = await getPolicy();
  const list: any[] = await Invoice.find({
    ...filter,
    status: { $in: ["unpaid", "partial"] },
    dueDate: { $lt: new Date() },
  });
  for (const inv of list) {
    if (!inv.lateFee) {
      inv.lateFee = r2((inv.total * policy.fees.lateFeePercent) / 100);
      inv.total = r2(inv.total + inv.lateFee);
    }
    inv.status = "overdue";
    await inv.save();
  }
  return list.length;
}
export async function recordPayment(
  d: { invoice: string; amount: number; method: string; reference?: string },
  userId?: string,
) {
  const inv: any = await Invoice.findById(d.invoice);
  if (!inv) throw notFound("Invoice not found");
  if (["cancelled", "refunded", "paid"].includes(inv.status))
    throw bad(`Invoice is ${inv.status}`);
  const due = outstanding(inv);
  if (d.amount > due + 0.001)
    throw bad(`Payment exceeds outstanding balance (${due})`);
  // atomic update guards against concurrent over-payment
  const upd = await Invoice.findOneAndUpdate(
    { _id: inv._id, paid: inv.paid },
    { $inc: { paid: d.amount } },
    { returnDocument: "after" },
  );
  if (!upd) throw conflict("Invoice changed concurrently, please retry");
  const paidFull = outstanding(upd) <= 0.001;
  upd.status = paidFull ? "paid" : "partial";
  await upd.save();
  const pay: any = await Payment.create({
    invoice: inv._id,
    student: inv.student,
    amount: d.amount,
    method: d.method,
    reference: d.reference,
    receivedBy: userId,
  });
  const st: any = await Student.findById(inv.student).select("user");
  if (st)
    await notify([st.user], {
      title: "Payment received",
      body: `${d.amount} received for ${inv.invoiceNo}.`,
      kind: "fee",
      link: "/student/fees",
    });
  return { payment: pay, invoice: upd };
}
/** Online payment: only enabled when a gateway is configured. Gateway call is an integration point. */
export async function startOnlinePayment(invoiceId: string, amount: number) {
  if (!env.payment.gateway || !env.payment.key)
    throw bad(
      "Online payments are not configured. Set PAYMENT_GATEWAY and PAYMENT_API_KEY (see docs/CONFIGURATION.md).",
    );
  throw bad(
    `Gateway "${env.payment.gateway}" adapter is not implemented yet; see docs/KNOWN_LIMITATIONS.md`,
  );
}
export async function requestRefund(
  studentId: string,
  invoiceId: string,
  amount: number,
  reason: string,
) {
  const inv: any = await Invoice.findOne({
    _id: invoiceId,
    student: studentId,
  });
  if (!inv) throw notFound("Invoice not found");
  if (amount > inv.paid) throw bad("Refund exceeds the amount paid");
  return Refund.create({
    invoice: invoiceId,
    student: studentId,
    amount,
    reason,
  });
}
export async function decideRefund(
  id: string,
  approve: boolean,
  userId: string,
  note?: string,
) {
  const rf: any = await Refund.findById(id);
  if (!rf) throw notFound("Refund request not found");
  if (rf.status !== "pending") throw bad("Refund already decided");
  rf.status = approve ? "processed" : "rejected";
  rf.decidedBy = userId;
  rf.note = note;
  await rf.save();
  if (approve) {
    const inv: any = await Invoice.findById(rf.invoice);
    inv.paid = r2(Math.max(0, inv.paid - rf.amount));
    inv.status = inv.paid <= 0 ? "refunded" : "partial";
    await inv.save();
    await Payment.create({
      invoice: inv._id,
      student: inv.student,
      amount: rf.amount,
      method: "bank",
      status: "refunded",
      reference: `refund:${rf._id}`,
      receivedBy: userId,
    });
  }
  const st: any = await Student.findById(rf.student).select("user");
  if (st)
    await notify([st.user], {
      title: `Refund ${approve ? "approved" : "rejected"}`,
      body: note,
      kind: "fee",
    });
  return rf;
}
export async function studentBalance(studentId: string) {
  await refreshOverdue({ student: studentId });
  const invs: any[] = await Invoice.find({
    student: studentId,
    status: { $nin: ["cancelled", "refunded"] },
  }).lean();
  return {
    billed: r2(invs.reduce((s, i) => s + i.total, 0)),
    paid: r2(invs.reduce((s, i) => s + i.paid, 0)),
    outstanding: r2(invs.reduce((s, i) => s + outstanding(i), 0)),
    overdue: invs.filter((i) => i.status === "overdue").length,
  };
}
// ---- scholarships ----
export async function eligibility(studentId: string) {
  const policy = await getPolicy();
  const st: any = await Student.findById(studentId).lean();
  if (!st) throw notFound("Student not found");
  const list: any[] = await Scholarship.find({ active: true }).lean();
  return list.map((s) => {
    const reasons: string[] = [];
    const minCgpa =
      s.minCgpa ??
      (s.kind === "merit" ? policy.scholarship.meritMinCgpa : undefined);
    const maxIncome =
      s.maxIncome ??
      (s.kind === "need" ? policy.scholarship.needBasedMaxIncome : undefined);
    if (minCgpa !== undefined && (st.cgpa || 0) < minCgpa)
      reasons.push(`CGPA ${st.cgpa || 0} below required ${minCgpa}`);
    if (
      maxIncome !== undefined &&
      (st.familyIncome === undefined || st.familyIncome > maxIncome)
    )
      reasons.push(`Family income must be at most ${maxIncome}`);
    const existing = (s.awards || []).find(
      (a: any) =>
        String(a.student) === studentId &&
        ["applied", "awarded"].includes(a.status),
    );
    return {
      scholarship: s,
      eligible: reasons.length === 0,
      reasons,
      status: existing?.status,
    };
  });
}
export async function applyScholarship(
  studentId: string,
  scholarshipId: string,
) {
  const e = (await eligibility(studentId)).find(
    (x) => String(x.scholarship._id) === scholarshipId,
  );
  if (!e) throw notFound("Scholarship not found");
  if (!e.eligible)
    throw bad("Not eligible: " + e.reasons.join("; "), e.reasons);
  if (e.status)
    throw conflict(
      `You already have an "${e.status}" application for this scholarship`,
    );
  const sem: any = await Semester.findOne({ current: true }).select("_id");
  await Scholarship.updateOne(
    { _id: scholarshipId },
    {
      $push: {
        awards: { student: studentId, semester: sem?._id, status: "applied" },
      },
    },
  );
  return { applied: true };
}
export async function decideAward(
  scholarshipId: string,
  awardId: string,
  status: "awarded" | "rejected" | "revoked",
  note?: string,
) {
  const s: any = await Scholarship.findById(scholarshipId);
  if (!s) throw notFound("Scholarship not found");
  const a = s.awards.id(awardId);
  if (!a) throw notFound("Award application not found");
  a.status = status;
  a.note = note;
  await s.save();
  const st: any = await Student.findById(a.student).select("user");
  if (st)
    await notify([st.user], {
      title: `Scholarship ${status}`,
      body: `${s.name}: ${status}`,
      kind: "scholarship",
    });
  return s;
}
