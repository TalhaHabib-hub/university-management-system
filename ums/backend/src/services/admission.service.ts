import { Application, Program, User, Student, Document } from "../models";
import { getPolicy } from "../config/policy";
import { bad, conflict, forbid, notFound } from "../utils/errors";
import { notify, notifyRole } from "./notify";
import { hash } from "./auth.service";
import { randomToken } from "../utils/crypto";

export const TRANSITIONS: Record<string, string[]> = {
  draft: ["submitted", "withdrawn"],
  submitted: ["under_review", "rejected", "withdrawn"],
  under_review: ["documents_verified", "rejected", "withdrawn"],
  documents_verified: [
    "test_scheduled",
    "interview_scheduled",
    "shortlisted",
    "rejected",
    "withdrawn",
  ],
  test_scheduled: [
    "interview_scheduled",
    "shortlisted",
    "rejected",
    "withdrawn",
  ],
  interview_scheduled: ["shortlisted", "rejected", "withdrawn"],
  shortlisted: ["offered", "rejected", "withdrawn"],
  offered: ["accepted", "rejected", "withdrawn"],
  accepted: ["enrolled", "withdrawn"],
  enrolled: [],
  rejected: [],
  withdrawn: [],
};
export const canTransition = (from: string, to: string) =>
  (TRANSITIONS[from] || []).includes(to);
export function meritScore(
  a: { academic: number; test?: number; interview?: number },
  w: { academic: number; test: number; interview: number },
) {
  const test = a.test ?? 0,
    iv = a.interview ?? 0;
  return (
    Math.round(
      (a.academic * w.academic + test * w.test + iv * w.interview) * 100,
    ) / 100
  );
}
export async function checkEligibility(program: any, academicPct?: number) {
  const policy = await getPolicy();
  const min = program.minPercentage ?? policy.admission.minPercentage;
  const reasons: string[] = [];
  if (academicPct === undefined || academicPct === null)
    reasons.push("Previous academic percentage is required");
  else if (academicPct < min)
    reasons.push(`Minimum ${min}% required; you have ${academicPct}%`);
  return { eligible: reasons.length === 0, reasons, minPercentage: min };
}
export async function createDraft(userId: string, d: any) {
  const prog: any = await Program.findById(d.program);
  if (!prog || !prog.active) throw notFound("Program not found");
  if (
    await Application.exists({
      applicant: userId,
      program: d.program,
      status: { $nin: ["rejected", "withdrawn"] },
    })
  )
    throw conflict("You already have an active application for this program");
  return Application.create({
    applicant: userId,
    program: d.program,
    preference2: d.preference2,
    personal: d.personal,
    academic: d.academic,
    documents: d.documents || [],
    appNo: `APP-${new Date().getFullYear()}-${randomToken(3).toUpperCase()}`,
    history: [{ status: "draft", by: userId }],
  });
}
async function setStatus(app: any, to: string, by: string, note?: string) {
  if (!canTransition(app.status, to))
    throw bad(`Cannot move application from "${app.status}" to "${to}"`);
  app.status = to;
  app.history.push({ status: to, by, note });
  await app.save();
  await notify([app.applicant], {
    title: "Application update",
    body: `Your application ${app.appNo} is now: ${to.replace(/_/g, " ")}${note ? " — " + note : ""}`,
    kind: "admission",
    link: "/student/admission",
  });
  return app;
}
export async function submit(userId: string, appId: string) {
  const app: any = await Application.findOne({ _id: appId, applicant: userId });
  if (!app) throw notFound("Application not found");
  const prog: any = await Program.findById(app.program);
  const el = await checkEligibility(prog, app.academic?.percentage);
  if (!el.eligible)
    throw bad("Not eligible: " + el.reasons.join("; "), el.reasons);
  if (!app.personal?.fullName || !app.personal?.phone)
    throw bad("Personal details (name and phone) are required");
  if (!app.documents?.length)
    throw bad("At least one supporting document must be uploaded");
  await setStatus(app, "submitted", userId);
  await notifyRole(["admission"], {
    title: "New application",
    body: `${app.personal.fullName} applied (${app.appNo}).`,
    kind: "admission",
    link: "/admission/applications",
  });
  return app;
}
export async function transition(
  appId: string,
  to: string,
  by: string,
  note?: string,
  extra?: any,
) {
  const app: any = await Application.findById(appId);
  if (!app) throw notFound("Application not found");
  if (
    to === "documents_verified" &&
    (!app.documents.length || app.documents.some((d: any) => !d.verified))
  )
    throw bad("All uploaded documents must be verified first");
  if (to === "test_scheduled") {
    if (!extra?.date) throw bad("Test date is required");
    app.testSlot = { date: extra.date, venue: extra.venue };
  }
  if (to === "interview_scheduled") {
    if (!extra?.date) throw bad("Interview date is required");
    app.interview = {
      date: extra.date,
      venue: extra.venue,
      notes: extra.notes,
    };
  }
  if (to === "offered") {
    app.offerLetterNo = `OFFER-${new Date().getFullYear()}-${randomToken(3).toUpperCase()}`;
  }
  return setStatus(app, to, by, note);
}
export async function verifyDocument(
  appId: string,
  index: number,
  userId: string,
  verified: boolean,
  note?: string,
) {
  const app: any = await Application.findById(appId);
  if (!app) throw notFound("Application not found");
  const d = app.documents[index];
  if (!d) throw notFound("Document not found");
  d.verified = verified;
  d.verifiedBy = userId;
  d.note = note;
  await app.save();
  return app;
}
export async function scores(appId: string, test?: number, interview?: number) {
  const app: any = await Application.findById(appId);
  if (!app) throw notFound("Application not found");
  for (const [k, v] of [
    ["test", test],
    ["interview", interview],
  ] as const)
    if (v !== undefined && (v < 0 || v > 100))
      throw bad(`${k} score must be 0-100`);
  if (test !== undefined) app.testScore = test;
  if (interview !== undefined) app.interviewScore = interview;
  await app.save();
  return app;
}
/** Compute merit scores + ranks for a program; auto-shortlist the top `seats` verified applicants. */
export async function generateMeritList(
  programId: string,
  by: string,
  autoShortlist = true,
) {
  const policy = await getPolicy();
  const prog: any = await Program.findById(programId);
  if (!prog) throw notFound("Program not found");
  const apps: any[] = await Application.find({
    program: programId,
    status: {
      $in: [
        "documents_verified",
        "test_scheduled",
        "interview_scheduled",
        "shortlisted",
      ],
    },
  });
  for (const a of apps)
    a.meritScore = meritScore(
      {
        academic: a.academic?.percentage || 0,
        test: a.testScore,
        interview: a.interviewScore,
      },
      policy.admission.meritWeights,
    );
  apps.sort(
    (a, b) =>
      b.meritScore - a.meritScore ||
      (b.academic?.percentage || 0) - (a.academic?.percentage || 0),
  );
  let rank = 0;
  for (const a of apps) {
    a.meritRank = ++rank;
    await a.save();
  }
  let shortlisted = 0;
  if (autoShortlist)
    for (const a of apps.slice(0, prog.seats))
      if (
        a.status !== "shortlisted" &&
        canTransition(a.status, "shortlisted")
      ) {
        await setStatus(a, "shortlisted", by, `Merit rank ${a.meritRank}`);
        shortlisted++;
      }
  return {
    ranked: apps.length,
    seats: prog.seats,
    shortlisted,
    list: apps.map((a) => ({
      id: a._id,
      appNo: a.appNo,
      name: a.personal?.fullName,
      meritScore: a.meritScore,
      rank: a.meritRank,
      status: a.status,
    })),
  };
}
export async function accept(userId: string, appId: string) {
  const app: any = await Application.findOne({ _id: appId, applicant: userId });
  if (!app) throw notFound("Application not found");
  return setStatus(app, "accepted", userId, "Offer accepted");
}
export async function enroll(appId: string, by: string) {
  const app: any = await Application.findById(appId);
  if (!app) throw notFound("Application not found");
  if (app.status !== "accepted")
    throw bad("Applicant must accept the offer before enrollment");
  const prog: any = await Program.findById(app.program).populate("department");
  const enrolledCount = await Student.countDocuments({
    program: app.program,
    batchYear: new Date().getFullYear(),
  });
  if (enrolledCount >= prog.seats)
    throw conflict("No seats left in this program");
  const year = new Date().getFullYear();
  const seq =
    (await Student.countDocuments({
      regNo: new RegExp(`^${year}-${prog.code}-`),
    })) + 1;
  const regNo = `${year}-${prog.code}-${String(seq).padStart(4, "0")}`;
  const st: any = await Student.create({
    user: app.applicant,
    regNo,
    program: app.program,
    department: prog.department?._id,
    batchYear: year,
    dob: app.personal?.dob,
    gender: app.personal?.gender,
    address: app.personal?.address,
    familyIncome: app.personal?.familyIncome,
  });
  app.student = st._id;
  await setStatus(app, "enrolled", by, `Registration number ${regNo}`);
  return { application: app, student: st };
}
