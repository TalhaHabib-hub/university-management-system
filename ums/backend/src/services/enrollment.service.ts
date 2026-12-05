import {
  Enrollment,
  Course,
  Semester,
  Student,
  TimetableEntry,
  Invoice,
} from "../models";
import { getPolicy } from "../config/policy";
import { bad, conflict, notFound } from "../utils/errors";
import { getPolicy as gp } from "../config/policy";

export const overlap = (
  a: { start: string; end: string },
  b: { start: string; end: string },
) => a.start < b.end && b.start < a.end;

export async function currentSemester(id?: string) {
  const sem: any = id
    ? await Semester.findById(id)
    : await Semester.findOne({ current: true });
  if (!sem) throw bad("No active semester found");
  return sem;
}
export async function validateEnrollment(
  studentId: string,
  courseId: string,
  semesterId?: string,
) {
  const policy = await getPolicy();
  const sem = await currentSemester(semesterId);
  if (!sem.registrationOpen)
    throw bad("Course registration is closed for this semester");
  const student: any = await Student.findById(studentId);
  if (!student) throw notFound("Student profile not found");
  if (student.status !== "active")
    throw bad(
      `Student status is "${student.status}"; registration not allowed`,
    );
  const course: any = await Course.findById(courseId);
  if (!course || !course.active) throw notFound("Course not found or inactive");
  if (
    await Enrollment.exists({
      student: studentId,
      course: courseId,
      semester: sem._id,
      status: "enrolled",
    })
  )
    throw conflict("Already enrolled in this course");
  // prerequisites: each must be completed with a passing mark
  if (course.prerequisites?.length) {
    const done: any[] = await Enrollment.find({
      student: studentId,
      course: { $in: course.prerequisites },
      status: "completed",
    })
      .select("course marks")
      .lean();
    const passed = new Set(
      done
        .filter((d) => d.marks >= policy.grading.passMark)
        .map((d) => String(d.course)),
    );
    const missing = course.prerequisites.filter(
      (p: any) => !passed.has(String(p)),
    );
    if (missing.length) {
      const names: any[] = await Course.find({ _id: { $in: missing } })
        .select("code title")
        .lean();
      throw bad(
        "Prerequisites not met: " + names.map((n) => n.code).join(", "),
        names,
      );
    }
  }
  // credit limit
  const mine: any[] = await Enrollment.find({
    student: studentId,
    semester: sem._id,
    status: "enrolled",
  })
    .populate("course", "credits code")
    .lean();
  const credits =
    mine.reduce((s, e) => s + e.course.credits, 0) + course.credits;
  if (credits > policy.enrollment.maxCreditsPerSemester)
    throw bad(
      `Credit limit exceeded (${credits}/${policy.enrollment.maxCreditsPerSemester})`,
    );
  // timetable clash with already-enrolled courses
  const newSlots: any[] = await TimetableEntry.find({
    semester: sem._id,
    course: courseId,
  }).lean();
  if (newSlots.length && mine.length) {
    const other: any[] = await TimetableEntry.find({
      semester: sem._id,
      course: { $in: mine.map((m) => m.course._id) },
    })
      .populate("course", "code")
      .lean();
    for (const a of newSlots)
      for (const b of other)
        if (a.day === b.day && overlap(a, b))
          throw conflict(
            `Timetable clash with ${b.course.code} (${a.start}-${a.end})`,
          );
  }
  // overdue fees block (configurable by presence of overdue invoices)
  if (await Invoice.exists({ student: studentId, status: "overdue" }))
    throw bad("Registration blocked: you have overdue fee invoices");
  return { sem, course, student };
}
export async function register(
  studentId: string,
  courseId: string,
  semesterId?: string,
) {
  const { sem, course } = await validateEnrollment(
    studentId,
    courseId,
    semesterId,
  );
  const e: any = await Enrollment.create({
    student: studentId,
    course: courseId,
    semester: sem._id,
    credits: course.credits,
  });
  // capacity check after insert (race-safe without transactions): roll back if over the limit
  const count = await Enrollment.countDocuments({
    course: courseId,
    semester: sem._id,
    status: "enrolled",
  });
  if (count > course.capacity) {
    await Enrollment.deleteOne({ _id: e._id });
    throw conflict("Course is full");
  }
  return e;
}
export async function drop(studentId: string, enrollmentId: string) {
  const e: any = await Enrollment.findOne({
    _id: enrollmentId,
    student: studentId,
  });
  if (!e) throw notFound("Enrollment not found");
  if (e.status !== "enrolled")
    throw bad("Only active enrollments can be dropped");
  const sem: any = await Semester.findById(e.semester);
  if (!sem?.registrationOpen) throw bad("The add/drop period is closed");
  e.status = "dropped";
  await e.save();
  return e;
}
export async function conflictsFor(entry: any, ignoreId?: string) {
  const sameDay: any[] = await TimetableEntry.find({
    semester: entry.semester,
    day: entry.day,
    ...(ignoreId ? { _id: { $ne: ignoreId } } : {}),
  })
    .populate("course", "code")
    .populate({ path: "teacher", populate: { path: "user", select: "name" } })
    .lean();
  const out: any[] = [];
  for (const o of sameDay) {
    if (!overlap(entry, o)) continue;
    if (o.room === entry.room)
      out.push({
        type: "room",
        message: `Room ${o.room} is already used by ${o.course?.code} (${o.start}-${o.end})`,
        with: o._id,
      });
    if (String(o.teacher?._id) === String(entry.teacher))
      out.push({
        type: "teacher",
        message: `Teacher already teaches ${o.course?.code} at that time`,
        with: o._id,
      });
    if (
      entry.program &&
      String(o.program) === String(entry.program) &&
      (o.section || "A") === (entry.section || "A")
    )
      out.push({
        type: "class",
        message: `The class already has ${o.course?.code} at that time`,
        with: o._id,
      });
  }
  return out;
}
export async function createTimetableEntry(d: any) {
  if (d.start >= d.end) throw bad("End time must be after start time");
  const c = await conflictsFor(d);
  if (c.length) throw conflict("Timetable conflict detected", c);
  return TimetableEntry.create(d);
}
