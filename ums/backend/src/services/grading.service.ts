import { Policy, getPolicy } from "../config/policy";
import { Enrollment, Result, Exam, Student, Course } from "../models";
import { bad, notFound } from "../utils/errors";
import { notify } from "./notify";

export function gradeFor(percent: number, policy: Policy) {
  const bands = [...policy.grading.bands].sort((a, b) => b.min - a.min);
  const band = bands.find((b) => percent >= b.min) || bands[bands.length - 1];
  return {
    letter: band.letter,
    points: band.points,
    passed: percent >= policy.grading.passMark,
  };
}
export interface GpaItem {
  credits: number;
  points: number;
}
export function gpa(items: GpaItem[]): number {
  const cr = items.reduce((s, i) => s + i.credits, 0);
  if (!cr) return 0;
  return (
    Math.round(
      (items.reduce((s, i) => s + i.points * i.credits, 0) / cr) * 100,
    ) / 100
  );
}
/** Weighted course percentage from published component results. */
export function coursePercent(
  parts: { marks: number; total: number; weight: number }[],
): number {
  const w = parts.reduce((s, p) => s + p.weight, 0);
  if (!w) return 0;
  return (
    Math.round(
      (parts.reduce((s, p) => s + (p.marks / p.total) * p.weight, 0) / w) *
        10000,
    ) / 100
  );
}
/** Recompute grades for one student's enrollment in a course/semester from published results. */
export async function recomputeEnrollment(
  studentId: any,
  courseId: any,
  semesterId: any,
) {
  const policy = await getPolicy();
  const results: any[] = await Result.find({
    student: studentId,
    course: courseId,
    semester: semesterId,
    status: "published",
  })
    .populate("exam", "totalMarks weight type")
    .lean();
  if (!results.length) return null;
  const pct = coursePercent(
    results.map((r) => ({
      marks: r.marks,
      total: r.exam.totalMarks,
      weight: r.exam.weight,
    })),
  );
  const g = gradeFor(pct, policy);
  const hasFinal = results.some((r) => r.exam.type === "final");
  const upd: any = { marks: pct, grade: g.letter, gradePoints: g.points };
  if (hasFinal) upd.status = g.passed ? "completed" : "failed";
  return Enrollment.findOneAndUpdate(
    { student: studentId, course: courseId, semester: semesterId },
    upd,
    { returnDocument: "after" },
  );
}
/** Semester GPA (one semester) and CGPA (latest attempt per course) for a student. */
export async function computeGpa(studentId: any) {
  const policy = await getPolicy();
  const enr: any[] = await Enrollment.find({
    student: studentId,
    status: { $in: ["completed", "failed"] },
    grade: { $exists: true },
  })
    .populate("course", "credits code title")
    .populate("semester", "name startDate")
    .lean();
  const latest = new Map<string, any>();
  for (const e of enr.sort(
    (a, b) =>
      +new Date(a.semester?.startDate || 0) -
      +new Date(b.semester?.startDate || 0),
  ))
    latest.set(String(e.course._id), e);
  const cumulative = gpa(
    [...latest.values()].map((e) => ({
      credits: e.course.credits,
      points: e.gradePoints ?? 0,
    })),
  );
  const earned = [...latest.values()]
    .filter((e) => e.marks >= policy.grading.passMark)
    .reduce((s, e) => s + e.course.credits, 0);
  const bySem = new Map<string, any>();
  for (const e of enr) {
    const k = String(e.semester?._id);
    const b = bySem.get(k) || {
      semester: e.semester?.name,
      startDate: e.semester?.startDate,
      items: [] as GpaItem[],
      courses: [] as any[],
    };
    b.items.push({ credits: e.course.credits, points: e.gradePoints ?? 0 });
    b.courses.push({
      code: e.course.code,
      title: e.course.title,
      credits: e.course.credits,
      marks: e.marks,
      grade: e.grade,
      points: e.gradePoints,
    });
    bySem.set(k, b);
  }
  const semesters = [...bySem.values()]
    .sort((a, b) => +new Date(a.startDate || 0) - +new Date(b.startDate || 0))
    .map((b) => ({
      semester: b.semester,
      gpa: gpa(b.items),
      credits: b.items.reduce((s: number, i: GpaItem) => s + i.credits, 0),
      courses: b.courses,
    }));
  return { cgpa: cumulative, creditsEarned: earned, semesters };
}
export async function refreshStudentGpa(studentId: any) {
  const r = await computeGpa(studentId);
  await Student.updateOne(
    { _id: studentId },
    { cgpa: r.cgpa, creditsEarned: r.creditsEarned },
  );
  return r;
}
export async function submitMarks(
  examId: string,
  rows: { student: string; marks: number }[],
  userId: string,
) {
  const exam: any = await Exam.findById(examId);
  if (!exam) throw notFound("Exam not found");
  for (const r of rows)
    if (r.marks > exam.totalMarks)
      throw bad(`Marks ${r.marks} exceed total ${exam.totalMarks}`);
  const enrolled = new Set(
    (
      await Enrollment.find({
        course: exam.course,
        semester: exam.semester,
        status: { $in: ["enrolled", "completed", "failed"] },
      })
        .select("student")
        .lean()
    ).map((e: any) => String(e.student)),
  );
  const notEnrolled = rows.filter((r) => !enrolled.has(r.student));
  if (notEnrolled.length)
    throw bad(
      "Some students are not enrolled in this course",
      notEnrolled.map((r) => r.student),
    );
  const existing: any[] = await Result.find({
    exam: examId,
    status: "published",
  })
    .select("student")
    .lean();
  const locked = new Set(existing.map((r) => String(r.student)));
  const ops = rows
    .filter((r) => !locked.has(r.student))
    .map((r) => ({
      updateOne: {
        filter: { exam: exam._id, student: r.student },
        update: {
          $set: {
            marks: r.marks,
            course: exam.course,
            semester: exam.semester,
            status: "submitted",
            submittedBy: userId,
          },
        },
        upsert: true,
      },
    }));
  if (ops.length) await Result.bulkWrite(ops as any);
  return { saved: ops.length, skippedPublished: rows.length - ops.length };
}
export async function publishResults(examId: string) {
  const exam: any = await Exam.findById(examId);
  if (!exam) throw notFound("Exam not found");
  const rs: any[] = await Result.find({
    exam: examId,
    status: { $in: ["submitted", "draft"] },
  });
  if (!rs.length) throw bad("No submitted marks to publish");
  await Result.updateMany(
    { exam: examId, status: { $in: ["submitted", "draft"] } },
    { status: "published" },
  );
  await Exam.updateOne({ _id: examId }, { published: true });
  const studentIds = [...new Set(rs.map((r) => String(r.student)))];
  for (const sid of studentIds) {
    await recomputeEnrollment(sid, exam.course, exam.semester);
    await refreshStudentGpa(sid);
  }
  const sts: any[] = await Student.find({ _id: { $in: studentIds } })
    .select("user")
    .lean();
  await notify(
    sts.map((s) => s.user),
    {
      title: "Results published",
      body: `Results for "${exam.title}" are now available.`,
      kind: "result",
      link: "/student/results",
    },
  );
  return { published: rs.length };
}
export async function transcript(studentId: string) {
  const s: any = await Student.findById(studentId)
    .populate("user", "name email")
    .populate({
      path: "program",
      select: "name code department",
      populate: { path: "department", select: "name" },
    })
    .lean();
  if (!s) throw notFound("Student not found");
  const g = await computeGpa(studentId);
  return {
    student: {
      id: s._id,
      name: s.user?.name,
      email: s.user?.email,
      regNo: s.regNo,
      program: s.program?.name,
      programCode: s.program?.code,
      department: s.program?.department?.name,
      status: s.status,
    },
    ...g,
  };
}
