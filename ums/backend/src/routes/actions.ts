import { Router } from "express";
import crypto from "crypto";
import * as M from "../models";
import { ah, ok } from "../utils/async";
import { authenticate, requirePerm, requireRole } from "../middleware/auth";
import { bad, forbid, notFound } from "../utils/errors";
import * as V from "../validators";
import * as enrollSvc from "../services/enrollment.service";
import * as attSvc from "../services/attendance.service";
import * as gradeSvc from "../services/grading.service";
import * as feeSvc from "../services/fees.service";
import * as admSvc from "../services/admission.service";
import * as libSvc from "../services/library.service";
import * as hostelSvc from "../services/hostel.service";
import * as hrSvc from "../services/hr.service";
import * as rep from "../services/reports.service";
import { dashboard } from "../services/dashboard.service";
import { hash } from "../services/auth.service";
import { getPolicy } from "../config/policy";
import { notify } from "../services/notify";
import { ROLES } from "../models";
import { teacherCourseIds } from "../services/crud";
import { z } from "zod";

export const actions = Router();
actions.use(authenticate);
const A = (req: any) => req.auth!;
const needStudent = (req: any) => {
  if (!A(req).studentId)
    throw bad(
      "This action requires a student profile. Complete admission first.",
    );
  return A(req).studentId as string;
};
const canSeeStudent = (req: any, sid: string) => {
  const a = A(req);
  if (a.role === "student") return a.studentId === sid;
  if (a.role === "parent") return (a.childIds || []).includes(sid);
  return true;
};

// ===== dashboard / policy =====
actions.get(
  "/dashboard",
  ah(async (req, res) => ok(res, await dashboard(A(req)))),
);
actions.get(
  "/policy",
  ah(async (_req, res) => ok(res, await getPolicy())),
);

// ===== people creation (user + profile) =====
const tempPw = () => crypto.randomBytes(9).toString("base64url") + "aA1";
async function makeUser(d: any, role: string) {
  if (!d.name || !d.email) throw bad("name and email are required");
  const pw = d.password || tempPw();
  const u: any = await M.User.create({
    name: d.name,
    email: d.email,
    phone: d.phone,
    role,
    passwordHash: await hash(pw),
    emailVerified: true,
  });
  return { u, pw: d.password ? undefined : pw };
}
actions.post(
  "/students",
  requirePerm("students", "create"),
  ah(async (req, res) => {
    const d = req.body;
    if (!d.program) throw bad("program is required");
    const prog: any = await M.Program.findById(d.program);
    if (!prog) throw notFound("Program not found");
    const { u, pw } = await makeUser(d, "student");
    try {
      const year = d.batchYear || new Date().getFullYear();
      const regNo =
        d.regNo ||
        `${year}-${prog.code}-${String((await M.Student.countDocuments({ program: prog._id, batchYear: year })) + 1).padStart(4, "0")}`;
      const st = await M.Student.create({
        user: u._id,
        regNo,
        program: prog._id,
        department: prog.department,
        batchYear: year,
        currentSemester: d.currentSemester || 1,
        dob: d.dob,
        gender: d.gender,
        address: d.address,
        guardianName: d.guardianName,
        guardianPhone: d.guardianPhone,
        familyIncome: d.familyIncome,
        campus: d.campus,
      });
      ok(res, { student: st, temporaryPassword: pw }, undefined, 201);
    } catch (e) {
      await M.User.deleteOne({ _id: u._id });
      throw e;
    }
  }),
);
actions.post(
  "/teachers",
  requirePerm("teachers", "create"),
  ah(async (req, res) => {
    const d = req.body;
    if (!d.department || !d.employeeId)
      throw bad("department and employeeId are required");
    if (A(req).role === "hod" && String(d.department) !== A(req).departmentId)
      throw forbid("HODs can only add teachers to their own department");
    const role = d.role === "hod" ? "hod" : "teacher";
    if (role === "hod" && !["super_admin", "hr"].includes(A(req).role))
      throw forbid();
    const { u, pw } = await makeUser(d, role);
    try {
      const t = await M.Teacher.create({
        user: u._id,
        employeeId: d.employeeId,
        department: d.department,
        designation: d.designation,
        qualification: d.qualification,
        joinDate: d.joinDate,
        salary: d.salary,
        officeHours: d.officeHours,
      });
      if (role === "hod")
        await M.Department.updateOne({ _id: d.department }, { head: t._id });
      ok(res, { teacher: t, temporaryPassword: pw }, undefined, 201);
    } catch (e) {
      await M.User.deleteOne({ _id: u._id });
      throw e;
    }
  }),
);
actions.post(
  "/parents",
  requirePerm("parents", "create"),
  ah(async (req, res) => {
    const { u, pw } = await makeUser(req.body, "parent");
    try {
      const children = req.body.children || [];
      const p: any = await M.Parent.create({
        user: u._id,
        children,
        relation: req.body.relation,
        phone: req.body.phone,
      });
      await M.Student.updateMany(
        { _id: { $in: children } },
        { $addToSet: { parents: p._id } },
      );
      ok(res, { parent: p, temporaryPassword: pw }, undefined, 201);
    } catch (e) {
      await M.User.deleteOne({ _id: u._id });
      throw e;
    }
  }),
);
actions.post(
  "/parents/:id/link",
  requirePerm("parents", "update"),
  ah(async (req, res) => {
    const p: any = await M.Parent.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { children: req.body.student } },
      { returnDocument: "after" },
    );
    if (!p) throw notFound();
    await M.Student.updateOne(
      { _id: req.body.student },
      { $addToSet: { parents: p._id } },
    );
    ok(res, p);
  }),
);
actions.post(
  "/users/:id/reset-password",
  requireRole("hr"),
  ah(async (req, res) => {
    const pw = tempPw();
    const u: any = await M.User.findById(req.params.id);
    if (!u) throw notFound();
    if (u.role === "super_admin" && A(req).role !== "super_admin")
      throw forbid();
    u.passwordHash = await hash(pw);
    await u.save();
    await M.RefreshToken.updateMany({ user: u._id }, { revoked: true });
    ok(res, { temporaryPassword: pw });
  }),
);
actions.get(
  "/meta/roles",
  ah(async (_req, res) => ok(res, ROLES)),
);

// ===== enrollment =====
actions.post(
  "/enrollments/register",
  requirePerm("enrollments", "read"),
  ah(async (req, res) => {
    const d = V.enrollSchema.parse(req.body);
    ok(
      res,
      await enrollSvc.register(needStudent(req), d.course, d.semester),
      undefined,
      201,
    );
  }),
);
actions.post(
  "/enrollments/validate",
  ah(async (req, res) => {
    const d = V.enrollSchema.parse(req.body);
    await enrollSvc.validateEnrollment(needStudent(req), d.course, d.semester);
    ok(res, { allowed: true });
  }),
);
actions.post(
  "/enrollments/:id/drop",
  ah(async (req, res) =>
    ok(res, await enrollSvc.drop(needStudent(req), req.params.id)),
  ),
);
actions.get(
  "/courses/:id/roster",
  requirePerm("enrollments", "read"),
  ah(async (req, res) => {
    const a = A(req);
    if (
      a.role === "teacher" &&
      !(await teacherCourseIds(a)).map(String).includes(req.params.id)
    )
      throw forbid("Not your course");
    const sem = await enrollSvc.currentSemester(
      req.query.semester as string | undefined,
    );
    const rows: any[] = await M.Enrollment.find({
      course: req.params.id,
      semester: sem._id,
      status: { $in: ["enrolled", "completed", "failed"] },
    })
      .populate({
        path: "student",
        select: "regNo user",
        populate: { path: "user", select: "name" },
      })
      .lean();
    ok(
      res,
      rows.map((e) => ({
        student: e.student._id,
        regNo: e.student.regNo,
        name: e.student.user?.name,
        grade: e.grade,
        marks: e.marks,
      })),
    );
  }),
);
// available courses for registration (student)
actions.get(
  "/registration/available",
  ah(async (req, res) => {
    const sid = needStudent(req);
    const st: any = await M.Student.findById(sid).lean();
    const sem = await enrollSvc.currentSemester().catch(() => null);
    if (!sem) return ok(res, { semester: null, courses: [] });
    const courses: any[] = await M.Course.find({
      active: true,
      $or: [
        { semester: sem._id },
        { semester: null },
        { semester: { $exists: false } },
      ],
    })
      .populate("prerequisites", "code title")
      .populate("department", "name")
      .lean();
    const mine: any[] = await M.Enrollment.find({
      student: sid,
      semester: sem._id,
      status: "enrolled",
    })
      .select("course")
      .lean();
    const mineSet = new Set(mine.map((m) => String(m.course)));
    const counts = new Map<string, number>();
    for (const c of courses)
      counts.set(
        String(c._id),
        await M.Enrollment.countDocuments({
          course: c._id,
          semester: sem._id,
          status: "enrolled",
        }),
      );
    ok(res, {
      semester: sem,
      open: sem.registrationOpen,
      courses: courses.map((c) => ({
        ...c,
        enrolled: counts.get(String(c._id)),
        seatsLeft: c.capacity - (counts.get(String(c._id)) || 0),
        registered: mineSet.has(String(c._id)),
      })),
    });
  }),
);

// ===== timetable =====
actions.get(
  "/timetable",
  requirePerm("timetable", "read"),
  ah(async (req, res) => {
    const a = A(req);
    const sem = await enrollSvc
      .currentSemester(req.query.semester as string | undefined)
      .catch(() => null);
    if (!sem) return ok(res, []);
    const q: any = { semester: sem._id };
    if (a.role === "student") {
      const cs = (
        await M.Enrollment.find({
          student: a.studentId,
          semester: sem._id,
          status: "enrolled",
        })
          .select("course")
          .lean()
      ).map((e: any) => e.course);
      q.course = { $in: cs };
    } else if (a.role === "parent") {
      const cs = (
        await M.Enrollment.find({
          student: { $in: a.childIds || [] },
          semester: sem._id,
          status: "enrolled",
        })
          .select("course")
          .lean()
      ).map((e: any) => e.course);
      q.course = { $in: cs };
    } else if (req.query.mine === "true" && a.teacherId)
      q.teacher = a.teacherId;
    if (req.query.program) q.program = req.query.program;
    if (req.query.course) q.course = req.query.course;
    if (req.query.teacher) q.teacher = req.query.teacher;
    ok(
      res,
      await M.TimetableEntry.find(q)
        .sort({ day: 1, start: 1 })
        .populate("course", "code title department")
        .populate({
          path: "teacher",
          select: "user",
          populate: { path: "user", select: "name" },
        })
        .populate("program", "name code")
        .lean(),
    );
  }),
);
const ttGuard = async (a: any, d: any) => {
  if (a.role === "hod") {
    const c: any = await M.Course.findById(d.course);
    if (!c || String(c.department) !== a.departmentId)
      throw forbid("HODs can only schedule courses of their own department");
  }
};
actions.post(
  "/timetable",
  requirePerm("timetable", "create"),
  ah(async (req, res) => {
    const d = V.timetableSchema.parse(req.body);
    await ttGuard(A(req), d);
    ok(res, await enrollSvc.createTimetableEntry(d), undefined, 201);
  }),
);
actions.post(
  "/timetable/check",
  requirePerm("timetable", "create"),
  ah(async (req, res) => {
    const d = V.timetableSchema.parse(req.body);
    const c = await enrollSvc.conflictsFor(d);
    ok(res, { conflicts: c, ok: c.length === 0 });
  }),
);
actions.patch(
  "/timetable/:id",
  requirePerm("timetable", "update"),
  ah(async (req, res) => {
    const cur: any = await M.TimetableEntry.findById(req.params.id);
    if (!cur) throw notFound();
    const d = V.timetableSchema.parse({
      ...cur.toObject(),
      semester: String(cur.semester),
      course: String(cur.course),
      teacher: String(cur.teacher),
      program: cur.program ? String(cur.program) : undefined,
      ...req.body,
    });
    await ttGuard(A(req), d);
    if (d.start >= d.end) throw bad("End time must be after start time");
    const c = await enrollSvc.conflictsFor(d, req.params.id);
    if (c.length)
      throw (await import("../utils/errors")).conflict(
        "Timetable conflict detected",
        c,
      );
    cur.set(d);
    await cur.save();
    ok(res, cur);
  }),
);
actions.delete(
  "/timetable/:id",
  requirePerm("timetable", "delete"),
  ah(async (req, res) => {
    const cur: any = await M.TimetableEntry.findById(req.params.id);
    if (!cur) throw notFound();
    await ttGuard(A(req), { course: cur.course });
    await cur.deleteOne();
    ok(res, { deleted: true });
  }),
);

// ===== attendance =====
actions.post(
  "/attendance/mark",
  requirePerm("attendance", "create"),
  ah(async (req, res) => {
    const d = V.markAttendanceSchema.parse(req.body);
    ok(res, await attSvc.mark(A(req), d.course, d.date, d.records));
  }),
);
actions.get(
  "/attendance/summary",
  requirePerm("attendance", "read"),
  ah(async (req, res) => {
    const sid = (req.query.student as string) || A(req).studentId;
    if (!sid) throw bad("student is required");
    if (!canSeeStudent(req, sid)) throw forbid();
    ok(res, await attSvc.summaryByCourse(sid));
  }),
);
actions.get(
  "/attendance/sheet",
  requirePerm("attendance", "read"),
  ah(async (req, res) => {
    // existing marks for a course/date
    const day = new Date(String(req.query.date || new Date().toISOString()));
    day.setUTCHours(0, 0, 0, 0);
    const rows: any[] = await M.Attendance.find({
      course: req.query.course,
      date: day,
    })
      .select("student status")
      .lean();
    ok(res, rows);
  }),
);

// ===== exams / marks / results =====
const examGuard = async (req: any, examId: string) => {
  const e: any = await M.Exam.findById(examId);
  if (!e) throw notFound("Exam not found");
  const a = A(req);
  if (
    a.role === "teacher" &&
    !(await teacherCourseIds(a)).map(String).includes(String(e.course))
  )
    throw forbid("Not your course");
  return e;
};
actions.get(
  "/exams/:id/marks",
  requirePerm("results", "read"),
  ah(async (req, res) => {
    const e = await examGuard(req, req.params.id);
    const roster: any[] = await M.Enrollment.find({
      course: e.course,
      semester: e.semester,
      status: { $in: ["enrolled", "completed", "failed"] },
    })
      .populate({
        path: "student",
        select: "regNo user",
        populate: { path: "user", select: "name" },
      })
      .lean();
    const rs = new Map(
      ((await M.Result.find({ exam: e._id }).lean()) as any[]).map((r) => [
        String(r.student),
        r,
      ]),
    );
    ok(res, {
      exam: e,
      rows: roster.map((r) => ({
        student: r.student._id,
        regNo: r.student.regNo,
        name: r.student.user?.name,
        marks: (rs.get(String(r.student._id)) as any)?.marks,
        status: (rs.get(String(r.student._id)) as any)?.status,
      })),
    });
  }),
);
actions.post(
  "/exams/:id/marks",
  requirePerm("results", "read"),
  ah(async (req, res) => {
    if (
      !["teacher", "hod", "exam_controller", "super_admin"].includes(
        A(req).role,
      )
    )
      throw forbid();
    await examGuard(req, req.params.id);
    const d = V.marksSchema.parse(req.body);
    ok(res, await gradeSvc.submitMarks(req.params.id, d.marks, A(req).id));
  }),
);
actions.post(
  "/exams/:id/publish",
  requireRole("exam_controller"),
  ah(async (req, res) => ok(res, await gradeSvc.publishResults(req.params.id))),
);
actions.post(
  "/exams/:id/registrations",
  ah(async (req, res) => {
    const sid = needStudent(req);
    const e: any = await M.Exam.findById(req.params.id);
    if (!e) throw notFound();
    if (
      !(await M.Enrollment.exists({
        student: sid,
        course: e.course,
        semester: e.semester,
        status: "enrolled",
      }))
    )
      throw bad("You are not enrolled in this course");
    await M.Exam.updateOne(
      { _id: e._id },
      { $addToSet: { registrations: sid } },
    );
    ok(res, { registered: true });
  }),
);
actions.post(
  "/exams/:id/seating",
  requireRole("exam_controller"),
  ah(async (req, res) => {
    // auto seating arrangement
    const e: any = await M.Exam.findById(req.params.id);
    if (!e) throw notFound();
    const rooms: { room: string; capacity: number }[] = req.body.rooms;
    if (!Array.isArray(rooms) || !rooms.length)
      throw bad("rooms [{room,capacity}] required");
    const regs: any[] = await M.Student.find({
      _id: {
        $in: e.registrations.length
          ? e.registrations
          : (
              await M.Enrollment.find({
                course: e.course,
                semester: e.semester,
                status: "enrolled",
              })
                .select("student")
                .lean()
            ).map((x: any) => x.student),
      },
    })
      .sort({ regNo: 1 })
      .select("_id")
      .lean();
    if (regs.reduce((s) => s, 0) === 0 && !regs.length)
      throw bad("No students to seat");
    const total = rooms.reduce((s, r) => s + Number(r.capacity), 0);
    if (total < regs.length)
      throw bad(`Rooms hold ${total} but ${regs.length} students need seats`);
    const seating: any[] = [];
    let i = 0;
    for (const r of rooms)
      for (let n = 1; n <= r.capacity && i < regs.length; n++)
        seating.push({ student: regs[i++]._id, room: r.room, seat: String(n) });
    e.seating = seating;
    await e.save();
    ok(res, { seated: seating.length });
  }),
);
actions.get(
  "/exams/:id/my-seat",
  ah(async (req, res) => {
    const e: any = await M.Exam.findById(req.params.id);
    if (!e) throw notFound();
    ok(
      res,
      e.seating.find((s: any) => String(s.student) === A(req).studentId) ||
        null,
    );
  }),
);
actions.post(
  "/rechecks/:id/decide",
  requireRole("exam_controller"),
  ah(async (req, res) => {
    const r: any = await M.Recheck.findById(req.params.id);
    if (!r) throw notFound();
    if (r.status !== "pending") throw bad("Already decided");
    const accept = !!req.body.accept;
    r.status = accept ? "completed" : "rejected";
    r.decidedBy = A(req).id;
    if (accept && req.body.newMarks !== undefined) {
      const res_: any = await M.Result.findById(r.result).populate("exam");
      if (req.body.newMarks > res_.exam.totalMarks || req.body.newMarks < 0)
        throw bad("Invalid marks");
      r.newMarks = req.body.newMarks;
      res_.marks = req.body.newMarks;
      await res_.save();
      await gradeSvc.recomputeEnrollment(
        res_.student,
        res_.course,
        res_.semester,
      );
      await gradeSvc.refreshStudentGpa(res_.student);
    }
    await r.save();
    const st: any = await M.Student.findById(r.student).select("user");
    if (st)
      await notify([st.user], {
        title: `Recheck ${r.status}`,
        body:
          accept && r.newMarks !== undefined
            ? `New marks: ${r.newMarks}`
            : "Marks unchanged",
        kind: "result",
      });
    ok(res, r);
  }),
);
actions.get(
  "/students/:id/gpa",
  ah(async (req, res) => {
    if (!canSeeStudent(req, req.params.id)) throw forbid();
    if (
      ![
        "student",
        "parent",
        "super_admin",
        "principal",
        "hod",
        "teacher",
        "exam_controller",
        "admission",
      ].includes(A(req).role)
    )
      throw forbid();
    ok(res, await gradeSvc.computeGpa(req.params.id));
  }),
);
actions.get(
  "/students/:id/transcript",
  ah(async (req, res) => {
    if (
      !canSeeStudent(req, req.params.id) ||
      ![
        "student",
        "parent",
        "super_admin",
        "principal",
        "exam_controller",
        "hod",
      ].includes(A(req).role)
    )
      throw forbid();
    const t = await gradeSvc.transcript(req.params.id);
    if (req.query.format === "pdf") {
      const buf = await rep.transcriptPdf(t);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="transcript-${t.student.regNo}.pdf"`,
      );
      return res.send(buf);
    }
    ok(res, t);
  }),
);
// assignment submissions
actions.post(
  "/assignments/:id/submit",
  ah(async (req, res) => {
    const sid = needStudent(req);
    const as: any = await M.Assignment.findById(req.params.id);
    if (!as) throw notFound();
    if (as.kind === "material")
      throw bad("Learning materials cannot be submitted");
    if (
      !(await M.Enrollment.exists({
        student: sid,
        course: as.course,
        status: "enrolled",
      }))
    )
      throw forbid("You are not enrolled in this course");
    if (as.dueDate && new Date(as.dueDate) < new Date())
      throw bad("The due date has passed");
    if (!req.body.text && !req.body.file)
      throw bad("Provide text or an uploaded file");
    const ex = as.submissions.find((s: any) => String(s.student) === sid);
    if (ex) {
      ex.text = req.body.text;
      ex.file = req.body.file;
      ex.submittedAt = new Date();
    } else
      as.submissions.push({
        student: sid,
        text: req.body.text,
        file: req.body.file,
      });
    await as.save();
    ok(res, { submitted: true });
  }),
);
actions.get(
  "/assignments/:id/mine",
  ah(async (req, res) => {
    const as: any = await M.Assignment.findById(req.params.id).lean();
    if (!as) throw notFound();
    ok(
      res,
      (as.submissions || []).find(
        (s: any) => String(s.student) === A(req).studentId,
      ) || null,
    );
  }),
);
actions.get(
  "/assignments/:id/submissions",
  requirePerm("assignments", "update"),
  ah(async (req, res) => {
    const as: any = await M.Assignment.findById(req.params.id)
      .populate({
        path: "submissions.student",
        select: "regNo user",
        populate: { path: "user", select: "name" },
      })
      .lean();
    if (!as) throw notFound();
    if (
      A(req).role === "teacher" &&
      !(await teacherCourseIds(A(req))).map(String).includes(String(as.course))
    )
      throw forbid();
    ok(res, as.submissions);
  }),
);
actions.post(
  "/assignments/:id/grade",
  requirePerm("assignments", "update"),
  ah(async (req, res) => {
    const as: any = await M.Assignment.findById(req.params.id);
    if (!as) throw notFound();
    if (
      A(req).role === "teacher" &&
      !(await teacherCourseIds(A(req))).map(String).includes(String(as.course))
    )
      throw forbid();
    const s = as.submissions.find(
      (x: any) => String(x.student) === req.body.student,
    );
    if (!s) throw notFound("Submission not found");
    const m = Number(req.body.marks);
    if (isNaN(m) || m < 0 || m > as.maxMarks)
      throw bad(`Marks must be between 0 and ${as.maxMarks}`);
    s.marks = m;
    s.feedback = req.body.feedback;
    await as.save();
    const st: any = await M.Student.findById(s.student).select("user");
    if (st)
      await notify([st.user], {
        title: "Assignment graded",
        body: `${as.title}: ${m}/${as.maxMarks}`,
        kind: "assignment",
      });
    ok(res, s);
  }),
);

// ===== finance =====
actions.post(
  "/invoices/generate",
  requireRole("finance"),
  ah(async (req, res) => {
    const d = z
      .object({
        student: V.oid,
        semester: V.oid,
        feeStructure: V.oid.optional(),
      })
      .parse(req.body);
    ok(
      res,
      await feeSvc.generateInvoice(d.student, d.semester, d.feeStructure),
      undefined,
      201,
    );
  }),
);
actions.post(
  "/invoices/generate-bulk",
  requireRole("finance"),
  ah(async (req, res) => {
    const d = z
      .object({
        semester: V.oid,
        program: V.oid.optional(),
        semesterNo: z.number().int().optional(),
      })
      .parse(req.body);
    ok(res, await feeSvc.generateBulk(d));
  }),
);
actions.post(
  "/invoices/refresh-overdue",
  requireRole("finance"),
  ah(async (_req, res) => ok(res, { updated: await feeSvc.refreshOverdue() })),
);
actions.get(
  "/invoices/balance/:student",
  ah(async (req, res) => {
    if (
      !canSeeStudent(req, req.params.student) ||
      [
        "librarian",
        "hr",
        "hostel_admin",
        "transport_admin",
        "teacher",
        "admission",
      ].includes(A(req).role)
    )
      throw forbid();
    ok(res, await feeSvc.studentBalance(req.params.student));
  }),
);
actions.post(
  "/invoices/:id/cancel",
  requireRole("finance"),
  ah(async (req, res) => {
    const inv: any = await M.Invoice.findById(req.params.id);
    if (!inv) throw notFound();
    if (inv.paid > 0) throw bad("Invoice has payments; refund first");
    inv.status = "cancelled";
    await inv.save();
    ok(res, inv);
  }),
);
actions.post(
  "/payments",
  requireRole("finance"),
  ah(async (req, res) => {
    const d = V.paymentSchema.parse(req.body);
    ok(res, await feeSvc.recordPayment(d, A(req).id), undefined, 201);
  }),
);
actions.post(
  "/payments/online",
  ah(async (req, res) => {
    const sid = needStudent(req);
    const d = V.paymentSchema.parse(req.body);
    const inv: any = await M.Invoice.findOne({ _id: d.invoice, student: sid });
    if (!inv) throw notFound("Invoice not found");
    ok(res, await feeSvc.startOnlinePayment(d.invoice, d.amount));
  }),
);
actions.post(
  "/refunds/request",
  ah(async (req, res) => {
    const sid = needStudent(req);
    const d = z
      .object({
        invoice: V.oid,
        amount: z.number().positive(),
        reason: z.string().min(3),
      })
      .parse(req.body);
    ok(
      res,
      await feeSvc.requestRefund(sid, d.invoice, d.amount, d.reason),
      undefined,
      201,
    );
  }),
);
actions.post(
  "/refunds/:id/decide",
  requireRole("finance"),
  ah(async (req, res) =>
    ok(
      res,
      await feeSvc.decideRefund(
        req.params.id,
        !!req.body.approve,
        A(req).id,
        req.body.note,
      ),
    ),
  ),
);
actions.get(
  "/scholarships/eligibility",
  ah(async (req, res) => ok(res, await feeSvc.eligibility(needStudent(req)))),
);
actions.post(
  "/scholarships/:id/apply",
  ah(async (req, res) =>
    ok(res, await feeSvc.applyScholarship(needStudent(req), req.params.id)),
  ),
);
actions.post(
  "/scholarships/:id/awards/:awardId/decide",
  requireRole("finance"),
  ah(async (req, res) =>
    ok(
      res,
      await feeSvc.decideAward(
        req.params.id,
        req.params.awardId,
        z.enum(["awarded", "rejected", "revoked"]).parse(req.body.status),
        req.body.note,
      ),
    ),
  ),
);
actions.post(
  "/scholarships/:id/award",
  requireRole("finance"),
  ah(async (req, res) => {
    const s: any = await M.Scholarship.findById(req.params.id);
    if (!s) throw notFound();
    const sem: any = await M.Semester.findOne({ current: true });
    s.awards.push({
      student: req.body.student,
      semester: sem?._id,
      status: "awarded",
      note: req.body.note,
    });
    await s.save();
    ok(res, s);
  }),
);

// ===== admissions =====
actions.get(
  "/applications/eligibility",
  ah(async (req, res) => {
    const p: any = await M.Program.findById(req.query.program);
    if (!p) throw notFound("Program not found");
    ok(
      res,
      await admSvc.checkEligibility(
        p,
        req.query.percentage === undefined
          ? undefined
          : Number(req.query.percentage),
      ),
    );
  }),
);
actions.get(
  "/applications",
  ah(async (req, res) => {
    const a = A(req);
    if (
      !["super_admin", "principal", "admission"].includes(a.role) &&
      a.role !== "student"
    )
      throw forbid();
    const q: any = a.role === "student" ? { applicant: a.id } : {};
    for (const k of ["status", "program"])
      if (req.query[k]) q[k] = req.query[k];
    if (req.query.q)
      q["personal.fullName"] = new RegExp(
        String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i",
      );
    const page = Math.max(1, +(req.query.page as string) || 1),
      limit = Math.min(100, +(req.query.limit as string) || 20);
    const [rows, total] = await Promise.all([
      M.Application.find(q)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("program", "name code")
        .populate("applicant", "name email")
        .lean(),
      M.Application.countDocuments(q),
    ]);
    ok(res, rows, { page, limit, total, pages: Math.ceil(total / limit) });
  }),
);
actions.get(
  "/applications/:id",
  ah(async (req, res) => {
    const a = A(req);
    if (!["super_admin", "principal", "admission", "student"].includes(a.role))
      throw forbid();
    const d: any = await M.Application.findOne(
      a.role === "student"
        ? { _id: req.params.id, applicant: a.id }
        : { _id: req.params.id },
    )
      .populate("program", "name code seats minPercentage")
      .populate("applicant", "name email")
      .lean();
    if (!d) throw notFound();
    ok(res, d);
  }),
);
actions.post(
  "/applications",
  requireRole("student"),
  ah(async (req, res) => {
    const d = z
      .object({
        program: V.oid,
        preference2: V.oid.optional(),
        personal: z.any().optional(),
        academic: z.any().optional(),
        documents: z
          .array(z.object({ name: z.string(), doc: V.oid }))
          .optional(),
      })
      .parse(req.body);
    if (A(req).studentId) throw bad("You are already an enrolled student");
    ok(res, await admSvc.createDraft(A(req).id, d), undefined, 201);
  }),
);
actions.patch(
  "/applications/:id",
  requireRole("student"),
  ah(async (req, res) => {
    const ap: any = await M.Application.findOne({
      _id: req.params.id,
      applicant: A(req).id,
    });
    if (!ap) throw notFound();
    if (ap.status !== "draft")
      throw bad("Only draft applications can be edited");
    for (const k of ["personal", "academic", "documents", "preference2"])
      if (req.body[k] !== undefined) ap.set(k, req.body[k]);
    await ap.save();
    ok(res, ap);
  }),
);
actions.post(
  "/applications/:id/submit",
  requireRole("student"),
  ah(async (req, res) =>
    ok(res, await admSvc.submit(A(req).id, req.params.id)),
  ),
);
actions.post(
  "/applications/:id/accept",
  requireRole("student"),
  ah(async (req, res) =>
    ok(res, await admSvc.accept(A(req).id, req.params.id)),
  ),
);
actions.post(
  "/applications/:id/withdraw",
  requireRole("student"),
  ah(async (req, res) => {
    const ap: any = await M.Application.findOne({
      _id: req.params.id,
      applicant: A(req).id,
    });
    if (!ap) throw notFound();
    ok(
      res,
      await admSvc.transition(
        String(ap._id),
        "withdrawn",
        A(req).id,
        "Withdrawn by applicant",
      ),
    );
  }),
);
const adm = requireRole("admission");
actions.post(
  "/applications/merit-list",
  adm,
  ah(async (req, res) =>
    ok(
      res,
      await admSvc.generateMeritList(
        V.oid.parse(req.body.program),
        A(req).id,
        req.body.autoShortlist !== false,
      ),
    ),
  ),
);
actions.post(
  "/applications/:id/transition",
  adm,
  ah(async (req, res) => {
    const d = z
      .object({
        to: z.string(),
        note: z.string().optional(),
        date: z.coerce.date().optional(),
        venue: z.string().optional(),
      })
      .parse(req.body);
    ok(res, await admSvc.transition(req.params.id, d.to, A(req).id, d.note, d));
  }),
);
actions.post(
  "/applications/:id/verify-document",
  adm,
  ah(async (req, res) =>
    ok(
      res,
      await admSvc.verifyDocument(
        req.params.id,
        Number(req.body.index),
        A(req).id,
        req.body.verified !== false,
        req.body.note,
      ),
    ),
  ),
);
actions.post(
  "/applications/:id/scores",
  adm,
  ah(async (req, res) =>
    ok(
      res,
      await admSvc.scores(
        req.params.id,
        req.body.testScore,
        req.body.interviewScore,
      ),
    ),
  ),
);
actions.post(
  "/applications/:id/enroll",
  adm,
  ah(async (req, res) =>
    ok(res, await admSvc.enroll(req.params.id, A(req).id), undefined, 201),
  ),
);

// ===== library =====
const lib = requireRole("librarian");
actions.post(
  "/library/issue",
  lib,
  ah(async (req, res) => {
    const d = z.object({ book: V.oid, user: V.oid }).parse(req.body);
    ok(res, await libSvc.issue(d.book, d.user), undefined, 201);
  }),
);
actions.post(
  "/library/loans/:id/return",
  lib,
  ah(async (req, res) => ok(res, await libSvc.returnBook(req.params.id))),
);
actions.post(
  "/library/loans/:id/renew",
  ah(async (req, res) =>
    ok(
      res,
      await libSvc.renew(
        req.params.id,
        A(req).role === "librarian" || A(req).role === "super_admin"
          ? undefined
          : A(req).id,
      ),
    ),
  ),
);
actions.post(
  "/library/loans/:id/pay-fine",
  lib,
  ah(async (req, res) => ok(res, await libSvc.payFine(req.params.id))),
);
actions.post(
  "/library/reserve",
  ah(async (req, res) =>
    ok(res, await libSvc.reserve(V.oid.parse(req.body.book), A(req).id)),
  ),
);
actions.get(
  "/library/overdue",
  lib,
  ah(async (_req, res) => ok(res, await libSvc.overdueList())),
);
actions.get(
  "/library/members",
  lib,
  ah(async (req, res) => {
    const q = String(req.query.q || "");
    ok(
      res,
      await M.User.find({
        active: true,
        role: {
          $in: ["student", "teacher", "hod", "hr", "finance", "admission"],
        },
        ...(q
          ? {
              $or: [
                {
                  name: new RegExp(
                    q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
                    "i",
                  ),
                },
                {
                  email: new RegExp(
                    q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
                    "i",
                  ),
                },
              ],
            }
          : {}),
      })
        .select("name email role")
        .limit(15)
        .lean(),
    );
  }),
);

// ===== hostel =====
actions.post(
  "/hostel-applications",
  ah(async (req, res) =>
    ok(
      res,
      await hostelSvc.apply(needStudent(req), {
        preferredHostel: req.body.preferredHostel,
        reason: req.body.reason,
      }),
      undefined,
      201,
    ),
  ),
);
const hs = requireRole("hostel_admin");
actions.post(
  "/hostel-applications/:id/allocate",
  hs,
  ah(async (req, res) =>
    ok(
      res,
      await hostelSvc.allocate(req.params.id, req.body.room, req.body.note),
    ),
  ),
);
actions.post(
  "/hostel-applications/:id/vacate",
  hs,
  ah(async (req, res) => ok(res, await hostelSvc.vacate(req.params.id))),
);
actions.post(
  "/hostel-applications/:id/reject",
  hs,
  ah(async (req, res) =>
    ok(res, await hostelSvc.reject(req.params.id, req.body.note)),
  ),
);

// ===== HR / leave / payroll =====
actions.post(
  "/leave-requests",
  ah(async (req, res) => {
    if (["student", "parent"].includes(A(req).role)) throw forbid();
    const d = V.leaveSchema.parse(req.body);
    ok(res, await hrSvc.createLeave(A(req), d), undefined, 201);
  }),
);
actions.post(
  "/leave-requests/:id/decide",
  ah(async (req, res) =>
    ok(
      res,
      await hrSvc.decideLeave(
        A(req),
        req.params.id,
        !!req.body.approve,
        req.body.note,
      ),
    ),
  ),
);
actions.post(
  "/leave-requests/:id/cancel",
  ah(async (req, res) => {
    const l: any = await M.LeaveRequest.findOne({
      _id: req.params.id,
      applicant: A(req).id,
    });
    if (!l || l.status !== "pending")
      throw bad("Only your pending requests can be cancelled");
    l.status = "cancelled";
    await l.save();
    ok(res, l);
  }),
);
actions.post(
  "/payroll/generate",
  requireRole("hr"),
  ah(async (req, res) =>
    ok(res, await hrSvc.generatePayroll(String(req.body.month))),
  ),
);
actions.post(
  "/payroll/:id/pay",
  requireRole("finance"),
  ah(async (req, res) => {
    const p: any = await M.Payroll.findById(req.params.id);
    if (!p) throw notFound();
    if (p.status === "paid") throw bad("Already paid");
    p.status = "paid";
    p.paidAt = new Date();
    await p.save();
    ok(res, p);
  }),
);
actions.post(
  "/payroll/:id/approve",
  requireRole("hr"),
  ah(async (req, res) => {
    const p: any = await M.Payroll.findById(req.params.id);
    if (!p) throw notFound();
    if (p.status !== "draft") throw bad("Only draft payroll can be approved");
    p.status = "approved";
    await p.save();
    ok(res, p);
  }),
);
actions.post(
  "/job-postings/:id/candidates",
  requireRole("hr"),
  ah(async (req, res) => {
    const j: any = await M.JobPosting.findById(req.params.id);
    if (!j) throw notFound();
    j.candidates.push({
      name: req.body.name,
      email: req.body.email,
      phone: req.body.phone,
    });
    await j.save();
    ok(res, j);
  }),
);
actions.post(
  "/job-postings/:id/candidates/:cid/stage",
  requireRole("hr"),
  ah(async (req, res) => {
    const j: any = await M.JobPosting.findById(req.params.id);
    if (!j) throw notFound();
    const c = j.candidates.id(req.params.cid);
    if (!c) throw notFound();
    c.stage = req.body.stage;
    await j.save();
    ok(res, j);
  }),
);
actions.post(
  "/approval-requests/:id/decide",
  requireRole("principal"),
  ah(async (req, res) =>
    ok(
      res,
      await hrSvc.decideApproval(
        A(req),
        req.params.id,
        !!req.body.approve,
        req.body.note,
      ),
    ),
  ),
);
actions.post(
  "/complaints/:id/respond",
  ah(async (req, res) => {
    const a = A(req);
    const c: any = await M.Complaint.findById(req.params.id);
    if (!c) throw notFound();
    const own = String(c.user) === a.id;
    if (
      !own &&
      ![
        "super_admin",
        "principal",
        "hostel_admin",
        "admission",
        "finance",
        "hod",
      ].includes(a.role)
    )
      throw forbid();
    if (!req.body.text) throw bad("text required");
    c.responses.push({ by: a.id, text: req.body.text });
    if (!own && req.body.status) c.status = req.body.status;
    await c.save();
    if (!own)
      await notify([c.user], {
        title: "Response to your complaint",
        body: req.body.text.slice(0, 120),
        kind: "complaint",
      });
    ok(res, c);
  }),
);
actions.post(
  "/complaints/:id/status",
  ah(async (req, res) => {
    if (
      ![
        "super_admin",
        "principal",
        "hostel_admin",
        "admission",
        "finance",
        "hod",
      ].includes(A(req).role)
    )
      throw forbid();
    const c: any = await M.Complaint.findByIdAndUpdate(
      req.params.id,
      {
        status: z
          .enum(["open", "in_progress", "resolved", "closed"])
          .parse(req.body.status),
      },
      { returnDocument: "after" },
    );
    if (!c) throw notFound();
    ok(res, c);
  }),
);

// ===== notifications & messages =====
actions.get(
  "/notifications",
  ah(async (req, res) => {
    const rows = await M.Notification.find({ user: A(req).id })
      .sort({ createdAt: -1 })
      .limit(Math.min(100, +(req.query.limit as string) || 30))
      .lean();
    ok(res, rows, {
      unread: await M.Notification.countDocuments({
        user: A(req).id,
        read: false,
      }),
    });
  }),
);
actions.post(
  "/notifications/read-all",
  ah(async (req, res) => {
    await M.Notification.updateMany(
      { user: A(req).id, read: false },
      { read: true },
    );
    ok(res, { done: true });
  }),
);
actions.patch(
  "/notifications/:id/read",
  ah(async (req, res) => {
    const n = await M.Notification.findOneAndUpdate(
      { _id: req.params.id, user: A(req).id },
      { read: true },
      { returnDocument: "after" },
    );
    if (!n) throw notFound();
    ok(res, n);
  }),
);
actions.get(
  "/messages",
  ah(async (req, res) => {
    const box =
      req.query.box === "sent" ? { from: A(req).id } : { to: A(req).id };
    ok(
      res,
      await M.Message.find(box)
        .sort({ createdAt: -1 })
        .limit(100)
        .populate("from", "name role")
        .populate("to", "name role")
        .lean(),
    );
  }),
);
actions.post(
  "/messages",
  ah(async (req, res) => {
    const d = z
      .object({
        to: V.oid,
        subject: z.string().max(200).optional(),
        body: z.string().min(1).max(5000),
      })
      .parse(req.body);
    const to: any = await M.User.findById(d.to);
    if (!to || !to.active) throw notFound("Recipient not found");
    const m: any = await M.Message.create({ from: A(req).id, ...d });
    await notify([d.to], {
      title: `Message from ${A(req).name}`,
      body: d.subject || d.body.slice(0, 80),
      kind: "message",
      link: "/messages",
    });
    ok(res, m, undefined, 201);
  }),
);
actions.patch(
  "/messages/:id/read",
  ah(async (req, res) => {
    const m = await M.Message.findOneAndUpdate(
      { _id: req.params.id, to: A(req).id },
      { read: true },
      { returnDocument: "after" },
    );
    if (!m) throw notFound();
    ok(res, m);
  }),
);
actions.get(
  "/messages/contacts",
  ah(async (req, res) => {
    const q = String(req.query.q || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    ok(
      res,
      await M.User.find({
        active: true,
        _id: { $ne: A(req).id },
        ...(q ? { name: new RegExp(q, "i") } : {}),
      })
        .select("name role")
        .limit(15)
        .lean(),
    );
  }),
);
actions.get(
  "/documents",
  ah(async (req, res) => {
    const a = A(req);
    const q: any = ["super_admin", "admission"].includes(a.role)
      ? {}
      : {
          $or: [
            { owner: a.id },
            { visibility: "public" },
            ...([
              "principal",
              "hr",
              "exam_controller",
              "finance",
              "hod",
              "teacher",
            ].includes(a.role)
              ? [{ visibility: "staff" }]
              : []),
          ],
        };
    ok(
      res,
      await M.Document.find(q)
        .sort({ createdAt: -1 })
        .limit(100)
        .select("-path")
        .lean(),
    );
  }),
);
actions.delete(
  "/documents/:id",
  ah(async (req, res) => {
    const d: any = await M.Document.findById(req.params.id);
    if (!d) throw notFound();
    if (String(d.owner) !== A(req).id && A(req).role !== "super_admin")
      throw forbid();
    const fs = await import("fs"),
      path = await import("path"),
      { env } = await import("../config/env");
    try {
      fs.unlinkSync(path.join(env.storage.uploadDir, path.basename(d.path)));
    } catch {
      /* already gone */
    }
    await d.deleteOne();
    ok(res, { deleted: true });
  }),
);

// ===== reports =====
actions.get(
  "/reports",
  requirePerm("reports", "read"),
  ah(async (_req, res) => ok(res, Object.keys(rep.REPORTS))),
);
actions.get(
  "/reports/:type",
  requirePerm("reports", "read"),
  ah(async (req, res) => {
    const REPORT_ROLES: Record<string, string[]> = {
      financial: ["super_admin", "principal", "finance"],
      "fee-defaulters": ["super_admin", "principal", "finance"],
      "library-activity": ["super_admin", "principal", "librarian"],
      "hostel-occupancy": ["super_admin", "principal", "hostel_admin"],
      "admission-statistics": ["super_admin", "principal", "admission"],
      "teacher-workload": ["super_admin", "principal", "hod", "hr"],
      "exam-results": ["super_admin", "principal", "exam_controller", "hod"],
      "department-performance": ["super_admin", "principal", "hod"],
      attendance: ["super_admin", "principal", "hod", "exam_controller"],
      "student-enrollment": [
        "super_admin",
        "principal",
        "admission",
        "hod",
        "exam_controller",
        "transport_admin",
        "hostel_admin",
        "librarian",
      ],
    };
    const allowed = REPORT_ROLES[req.params.type];
    if (allowed && !allowed.includes(A(req).role))
      throw forbid("Your role cannot access this report");
    const r = await rep.runReport(req.params.type, req.query);
    const f = String(req.query.format || "json");
    if (f === "xlsx") {
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${req.params.type}.xlsx"`,
      );
      return res.send(await rep.toXlsx(r));
    }
    if (f === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${req.params.type}.pdf"`,
      );
      return res.send(await rep.toPdf(r));
    }
    ok(res, r);
  }),
);
