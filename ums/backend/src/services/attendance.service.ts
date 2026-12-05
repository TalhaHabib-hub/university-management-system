import { Attendance, Enrollment, Student } from "../models";
import { getPolicy } from "../config/policy";
import { bad, forbid } from "../utils/errors";
import { notify } from "./notify";
import { currentSemester } from "./enrollment.service";

export function attendancePercent(c: {
  present?: number;
  late?: number;
  absent?: number;
  excused?: number;
}) {
  const attended = (c.present || 0) + (c.late || 0);
  const total = attended + (c.absent || 0); // excused sessions are excluded from the denominator
  return total ? Math.round((attended / total) * 10000) / 100 : 100;
}
export async function mark(
  auth: any,
  courseId: string,
  date: Date,
  records: { student: string; status: string }[],
) {
  const sem = await currentSemester();
  if (auth.role === "teacher" || auth.role === "hod") {
    const { Course } = await import("../models");
    const c: any = await Course.findById(courseId).lean();
    if (!c) throw bad("Course not found");
    if (
      !(c.instructors || []).map(String).includes(String(auth.teacherId)) &&
      auth.role === "teacher"
    )
      throw forbid("You are not an instructor of this course");
  }
  const enrolled = new Set(
    (
      await Enrollment.find({
        course: courseId,
        semester: sem._id,
        status: "enrolled",
      })
        .select("student")
        .lean()
    ).map((e: any) => String(e.student)),
  );
  const bad_ = records.filter((r) => !enrolled.has(r.student));
  if (bad_.length)
    throw bad(
      "Some students are not enrolled in this course",
      bad_.map((r) => r.student),
    );
  const day = new Date(date);
  day.setUTCHours(0, 0, 0, 0);
  await Attendance.bulkWrite(
    records.map((r) => ({
      updateOne: {
        filter: { course: courseId, student: r.student, date: day },
        update: {
          $set: { status: r.status, semester: sem._id, markedBy: auth.id },
        },
        upsert: true,
      },
    })) as any,
  );
  // warn students who fall below the threshold
  const policy = await getPolicy();
  const low: any[] = [];
  for (const r of records) {
    const s = await summary(r.student, courseId, sem._id);
    if (s.percent < policy.attendance.minPercent) low.push(r.student);
  }
  if (low.length) {
    const sts: any[] = await Student.find({ _id: { $in: low } })
      .select("user parents")
      .populate("parents", "user")
      .lean();
    await notify(
      sts.flatMap((s) => [
        s.user,
        ...(s.parents || []).map((p: any) => p.user),
      ]),
      {
        title: "Low attendance warning",
        body: `Attendance has fallen below ${policy.attendance.minPercent}% in a course.`,
        kind: "attendance",
        link: "/student/attendance",
      },
    );
  }
  return { saved: records.length, belowThreshold: low.length };
}
export async function summary(
  studentId: any,
  courseId?: any,
  semesterId?: any,
) {
  const q: any = { student: studentId };
  if (courseId) q.course = courseId;
  if (semesterId) q.semester = semesterId;
  const rows: any[] = await Attendance.find(q).select("status").lean();
  const c: any = { present: 0, absent: 0, late: 0, excused: 0 };
  rows.forEach((r) => c[r.status]++);
  return { ...c, total: rows.length, percent: attendancePercent(c) };
}
export async function summaryByCourse(studentId: string) {
  const sem = await currentSemester().catch(() => null);
  const q: any = { student: studentId };
  if (sem) q.semester = sem._id;
  const rows: any[] = await Attendance.find(q)
    .populate("course", "code title")
    .lean();
  const m = new Map<string, any>();
  for (const r of rows) {
    const k = String(r.course._id);
    const b = m.get(k) || {
      course: r.course,
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
    };
    b[r.status]++;
    m.set(k, b);
  }
  const policy = await getPolicy();
  return [...m.values()].map((b) => {
    const percent = attendancePercent(b);
    return {
      ...b,
      percent,
      belowThreshold: percent < policy.attendance.minPercent,
    };
  });
}
