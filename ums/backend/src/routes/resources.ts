import { Router } from "express";
import * as M from "../models";
import { crud, ownStudent, ownUser, teacherCourseIds } from "../services/crud";
import { hash } from "../services/auth.service";
import { bad, forbid } from "../utils/errors";
import { notifyRole } from "../services/notify";
import { password } from "../validators";
import { AuthCtx } from "../middleware/auth";

export const resources = Router();
const mount = (path: string, o: Parameters<typeof crud>[0]) =>
  resources.use("/" + path, crud(o));
const pop = (path: string, select?: string) => ({ path, select });

// ---- organisation ----
mount("campuses", {
  resource: "campuses",
  model: M.Campus,
  search: ["name", "code", "city"],
  sort: "name",
});
mount("faculties", {
  resource: "faculties",
  model: M.Faculty,
  search: ["name", "code"],
  populate: [pop("campus", "name")],
  sort: "name",
});
mount("departments", {
  resource: "departments",
  model: M.Department,
  search: ["name", "code"],
  filters: ["faculty"],
  populate: [
    pop("faculty", "name"),
    {
      path: "head",
      select: "user",
      populate: { path: "user", select: "name" },
    },
  ],
  sort: "name",
});
mount("programs", {
  resource: "programs",
  model: M.Program,
  search: ["name", "code"],
  filters: ["department", "level", "active"],
  populate: [pop("department", "name code")],
  sort: "name",
  canWrite: async (a, doc, body) =>
    a.role !== "hod" ||
    String(doc?.department ?? body?.department ?? "") === a.departmentId,
});
const oneCurrent = (Model: any) => async (body: any, _a: any, doc?: any) => {
  if (body.current === true)
    await Model.updateMany(doc ? { _id: { $ne: doc._id } } : {}, {
      current: false,
    });
  return body;
};
mount("academic-years", {
  resource: "academic-years",
  model: M.AcademicYear,
  search: ["name"],
  sort: "-startDate",
  beforeCreate: oneCurrent(M.AcademicYear),
  beforeUpdate: oneCurrent(M.AcademicYear),
});
mount("semesters", {
  resource: "semesters",
  model: M.Semester,
  search: ["name"],
  filters: ["academicYear", "current", "registrationOpen"],
  populate: [pop("academicYear", "name")],
  sort: "-startDate",
  beforeCreate: oneCurrent(M.Semester),
  beforeUpdate: oneCurrent(M.Semester),
});
mount("courses", {
  resource: "courses",
  model: M.Course,
  search: ["code", "title"],
  filters: ["department", "semester", "active"],
  sort: "code",
  populate: [
    pop("department", "name code"),
    pop("prerequisites", "code title"),
    {
      path: "instructors",
      select: "user",
      populate: { path: "user", select: "name" },
    },
  ],
  canWrite: async (a, doc, body) =>
    a.role !== "hod" ||
    String(doc?.department ?? body?.department ?? "") === a.departmentId,
  beforeDelete: async (doc) => {
    if (await M.Enrollment.exists({ course: doc._id }))
      throw bad("Course has enrollments; deactivate it instead of deleting");
  },
});
// ---- users ----
const PRIVILEGED = ["super_admin", "principal"];
mount("users", {
  resource: "users",
  model: M.User,
  search: ["name", "email"],
  filters: ["role", "active"],
  protect: [
    "passwordHash",
    "failedLogins",
    "lockUntil",
    "resetToken",
    "resetExpires",
    "emailVerifyToken",
  ],
  sort: "name",
  canWrite: (a, doc, body) =>
    a.role === "super_admin" ||
    (a.role === "hr" &&
      !PRIVILEGED.includes(body?.role) &&
      !PRIVILEGED.includes(doc?.role)),
  beforeCreate: async (b, a) => {
    const pw = password.safeParse(b.password);
    if (!pw.success) throw bad(pw.error.issues[0].message);
    const { password: p, ...rest } = b;
    return { ...rest, passwordHash: await hash(p), emailVerified: true };
  },
  beforeUpdate: async (b, a, doc) => {
    if (
      String(doc._id) === a.id &&
      (b.active === false || (b.role && b.role !== doc.role))
    )
      throw bad("You cannot deactivate or change the role of your own account");
    if (b.password) {
      const pw = password.safeParse(b.password);
      if (!pw.success) throw bad(pw.error.issues[0].message);
      b.passwordHash = await hash(b.password);
      delete b.password;
    }
    return b;
  },
  noDelete: true,
});
mount("parents", {
  resource: "parents",
  model: M.Parent,
  populate: [
    pop("user", "name email"),
    {
      path: "children",
      select: "regNo user",
      populate: { path: "user", select: "name" },
    },
  ],
  scope: (a) => (a.role === "parent" ? { _id: a.parentId } : null),
});
// ---- students/teachers (create via /api/people routes; generic read/update here) ----
mount("students", {
  resource: "students",
  model: M.Student,
  search: ["regNo"],
  filters: ["program", "department", "status", "currentSemester", "batchYear"],
  sort: "regNo",
  noCreate: true,
  protect: ["cgpa", "creditsEarned", "user"],
  populate: [
    pop("user", "name email phone"),
    pop("program", "name code"),
    pop("department", "name"),
  ],
  scope: (a) =>
    a.role === "student"
      ? { _id: a.studentId }
      : a.role === "parent"
        ? { _id: { $in: a.childIds || [] } }
        : null,
  noDelete: true,
});
mount("teachers", {
  resource: "teachers",
  model: M.Teacher,
  search: ["employeeId", "designation"],
  filters: ["department", "status"],
  sort: "employeeId",
  noCreate: true,
  protect: ["user"],
  populate: [pop("user", "name email phone"), pop("department", "name code")],
  canWrite: (a, doc) =>
    a.role !== "hod" || String(doc?.department) === a.departmentId,
  noDelete: true,
});
// ---- academics ----
const scopeCourseTeacher = async (a: AuthCtx) =>
  a.role === "teacher" || a.role === "hod"
    ? { course: { $in: await teacherCourseIds(a) } }
    : null;
mount("enrollments", {
  resource: "enrollments",
  model: M.Enrollment,
  filters: ["student", "course", "semester", "status"],
  populate: [
    {
      path: "student",
      select: "regNo user",
      populate: { path: "user", select: "name" },
    },
    pop("course", "code title credits"),
    pop("semester", "name"),
  ],
  scope: async (a) => ownStudent()(a) ?? (await scopeCourseTeacher(a)),
  noCreate: true,
  noUpdate: true,
  noDelete: true,
});
mount("attendance", {
  resource: "attendance",
  model: M.Attendance,
  filters: ["student", "course", "semester", "status", "date"],
  sort: "-date",
  populate: [
    pop("course", "code"),
    {
      path: "student",
      select: "regNo user",
      populate: { path: "user", select: "name" },
    },
  ],
  scope: async (a) => ownStudent()(a) ?? (await scopeCourseTeacher(a)),
  noCreate: true,
  noUpdate: true,
  noDelete: true,
});
mount("results", {
  resource: "results",
  model: M.Result,
  filters: ["student", "course", "semester", "exam", "status"],
  populate: [
    pop("exam", "title type totalMarks weight"),
    pop("course", "code title"),
    {
      path: "student",
      select: "regNo user",
      populate: { path: "user", select: "name" },
    },
  ],
  scope: async (a) => {
    const o = ownStudent()(a);
    if (o) return { ...o, status: "published" };
    return await scopeCourseTeacher(a);
  },
  noCreate: true,
  noUpdate: true,
  noDelete: true,
});
mount("rechecks", {
  resource: "rechecks",
  model: M.Recheck,
  filters: ["status", "student"],
  populate: [pop("result", "marks course exam")],
  scope: ownStudent(),
  protect: ["status", "newMarks", "decidedBy", "student"],
  beforeCreate: async (b, a) => {
    if (!a.studentId) throw forbid("Only students can request a recheck");
    const r: any = await M.Result.findOne({
      _id: b.result,
      student: a.studentId,
      status: "published",
    });
    if (!r) throw bad("Published result not found");
    if (await M.Recheck.exists({ result: b.result, status: "pending" }))
      throw bad("A recheck is already pending for this result");
    return { ...b, student: a.studentId };
  },
});
mount("assignments", {
  resource: "assignments",
  model: M.Assignment,
  search: ["title"],
  filters: ["course", "kind"],
  sort: "-dueDate",
  populate: [pop("course", "code title")],
  protect: ["submissions"],
  select: (a) =>
    a.role === "student" || a.role === "parent" ? "-submissions" : undefined,
  scope: async (a) => {
    if (a.role === "student") {
      const cs = (
        await M.Enrollment.find({ student: a.studentId, status: "enrolled" })
          .select("course")
          .lean()
      ).map((e: any) => e.course);
      return { course: { $in: cs } };
    }
    if (a.role === "teacher")
      return { course: { $in: await teacherCourseIds(a) } };
    return null;
  },
  canWrite: async (a, doc, body) => {
    if (a.role !== "teacher") return true;
    const ids = (await teacherCourseIds(a)).map(String);
    return ids.includes(String(doc?.course ?? body?.course));
  },
  beforeCreate: async (b, a) => ({ ...b, teacher: a.teacherId }),
});
mount("exams", {
  resource: "exams",
  model: M.Exam,
  search: ["title"],
  filters: ["course", "semester", "type", "published"],
  sort: "-date",
  populate: [pop("course", "code title"), pop("semester", "name")],
  protect: ["published", "seating", "registrations"],
  select: (a) =>
    a.role === "student" || a.role === "parent"
      ? "-seating -registrations"
      : undefined,
  canWrite: async (a, doc, body) => {
    if (a.role !== "teacher") return true;
    const ids = (await teacherCourseIds(a)).map(String);
    return ids.includes(String(doc?.course ?? body?.course));
  },
  beforeDelete: async (doc) => {
    if (await M.Result.exists({ exam: doc._id }))
      throw bad("Exam has recorded results and cannot be deleted");
  },
});
// ---- finance ----
mount("fee-structures", {
  resource: "fee-structures",
  model: M.FeeStructure,
  search: ["name"],
  filters: ["program", "semesterNo", "active"],
  populate: [pop("program", "name code")],
});
mount("invoices", {
  resource: "invoices",
  model: M.Invoice,
  search: ["invoiceNo"],
  filters: ["student", "semester", "status"],
  populate: [
    pop("semester", "name"),
    {
      path: "student",
      select: "regNo user",
      populate: { path: "user", select: "name" },
    },
  ],
  scope: ownStudent(),
  noCreate: true,
  noUpdate: true,
  noDelete: true,
});
mount("payments", {
  resource: "payments",
  model: M.Payment,
  filters: ["student", "invoice", "method", "status"],
  populate: [
    pop("invoice", "invoiceNo total"),
    {
      path: "student",
      select: "regNo user",
      populate: { path: "user", select: "name" },
    },
  ],
  scope: ownStudent(),
  noCreate: true,
  noUpdate: true,
  noDelete: true,
});
mount("refunds", {
  resource: "refunds",
  model: M.Refund,
  filters: ["status", "student"],
  populate: [
    pop("invoice", "invoiceNo"),
    {
      path: "student",
      select: "regNo user",
      populate: { path: "user", select: "name" },
    },
  ],
  scope: ownStudent(),
  noCreate: true,
  noUpdate: true,
  noDelete: true,
});
mount("scholarships", {
  resource: "scholarships",
  model: M.Scholarship,
  search: ["name"],
  filters: ["kind", "active"],
  protect: ["awards"],
  select: (a) =>
    a.role === "student" || a.role === "parent" ? "-awards" : undefined,
  populate: [
    {
      path: "awards.student",
      select: "regNo user",
      populate: { path: "user", select: "name" },
    },
  ],
});
// ---- HR ----
mount("employees", {
  resource: "employees",
  model: M.Employee,
  search: ["name", "employeeId", "position"],
  filters: ["department", "category", "status"],
  populate: [pop("department", "name")],
  sort: "name",
});
mount("employee-attendance", {
  resource: "employee-attendance",
  model: M.EmployeeAttendance,
  filters: ["employee", "status"],
  populate: [pop("employee", "name employeeId")],
  sort: "-date",
});
mount("payroll", {
  resource: "payroll",
  model: M.Payroll,
  filters: ["month", "status", "employee"],
  populate: [pop("employee", "name employeeId")],
  sort: "-month",
  noCreate: true,
  protect: ["net", "employee", "month"],
});
mount("job-postings", {
  resource: "job-postings",
  model: M.JobPosting,
  search: ["title"],
  filters: ["status", "department"],
  populate: [pop("department", "name")],
});
mount("leave-requests", {
  resource: "leave-requests",
  model: M.LeaveRequest,
  filters: ["status", "type", "applicantRole"],
  populate: [pop("applicant", "name role"), pop("department", "name")],
  noCreate: true,
  noUpdate: true,
  noDelete: true,
  scope: (a) =>
    ["super_admin", "principal", "hr"].includes(a.role)
      ? null
      : a.role === "hod"
        ? {
            $or: [
              { applicant: a.id },
              { department: a.departmentId, applicantRole: "teacher" },
            ],
          }
        : { applicant: a.id },
});
// ---- library / hostel / transport ----
mount("books", {
  resource: "books",
  model: M.Book,
  search: ["title", "author", "isbn", "category"],
  filters: ["category"],
  sort: "title",
  protect: ["reservations"],
  beforeCreate: async (b) => ({ ...b, available: b.copies ?? 1 }),
  beforeUpdate: async (b, a, doc) => {
    if (b.copies !== undefined) {
      const out = doc.copies - doc.available;
      if (b.copies < out) throw bad(`${out} copies are currently on loan`);
      b.available = b.copies - out;
    }
    return b;
  },
  beforeDelete: async (doc) => {
    if (await M.BookLoan.exists({ book: doc._id, status: "issued" }))
      throw bad("Book has active loans");
  },
});
mount("book-loans", {
  resource: "book-loans",
  model: M.BookLoan,
  filters: ["status", "user", "book"],
  populate: [pop("book", "title isbn"), pop("user", "name role")],
  scope: ownUser("user"),
  noCreate: true,
  noUpdate: true,
  noDelete: true,
});
mount("hostel-rooms", {
  resource: "hostel-rooms",
  model: M.HostelRoom,
  search: ["hostel", "roomNo"],
  filters: ["hostel", "status", "gender"],
  protect: ["occupied"],
  sort: "hostel",
  beforeUpdate: async (b, a, doc) => {
    if (b.capacity !== undefined && b.capacity < doc.occupied)
      throw bad("Capacity cannot be lower than current occupancy");
    return b;
  },
  beforeDelete: async (doc) => {
    if (doc.occupied > 0) throw bad("Room is occupied");
  },
});
mount("hostel-applications", {
  resource: "hostel-applications",
  model: M.HostelApplication,
  filters: ["status", "student"],
  populate: [
    pop("room", "hostel roomNo"),
    {
      path: "student",
      select: "regNo user gender",
      populate: { path: "user", select: "name" },
    },
  ],
  scope: ownStudent(),
  noCreate: true,
  noUpdate: true,
  noDelete: true,
});
mount("vehicles", {
  resource: "vehicles",
  model: M.Vehicle,
  search: ["plate", "model", "driver"],
  filters: ["status"],
});
mount("transport-routes", {
  resource: "transport-routes",
  model: M.TransportRoute,
  search: ["name", "code"],
  filters: ["active"],
  populate: [pop("vehicle", "plate capacity")],
});
mount("transport-registrations", {
  resource: "transport-registrations",
  model: M.TransportRegistration,
  filters: ["route", "status", "student"],
  populate: [
    pop("route", "name code fee"),
    {
      path: "student",
      select: "regNo user",
      populate: { path: "user", select: "name" },
    },
  ],
  scope: ownStudent(),
  protect: ["status"],
  canWrite: (a, doc) =>
    a.role !== "student" || !doc || String(doc.student) === a.studentId,
  beforeCreate: async (b, a) => {
    const student = a.role === "student" ? a.studentId : b.student;
    if (!student) throw bad("Student is required");
    const route: any = await M.TransportRoute.findById(b.route).populate(
      "vehicle",
    );
    if (!route || !route.active) throw bad("Route not available");
    const cap = route.vehicle?.capacity;
    if (
      cap &&
      (await M.TransportRegistration.countDocuments({
        route: route._id,
        status: "active",
      })) >= cap
    )
      throw bad("Vehicle capacity reached for this route");
    return { ...b, student };
  },
});
// ---- communication / system ----
mount("announcements", {
  resource: "announcements",
  model: M.Announcement,
  search: ["title", "body"],
  filters: ["pinned"],
  populate: [pop("author", "name role")],
  protect: ["author"],
  scope: (a) =>
    [
      "student",
      "parent",
      "teacher",
      "hod",
      "librarian",
      "hr",
      "finance",
      "exam_controller",
      "hostel_admin",
      "transport_admin",
      "admission",
    ].includes(a.role)
      ? {
          $or: [
            { audience: { $size: 0 } },
            { audience: a.role },
            { audience: "all" },
            { author: a.id },
          ],
        }
      : null,
  canWrite: (a, doc) =>
    !doc || a.role === "super_admin" || String(doc.author) === a.id,
  beforeCreate: (b, a) => ({ ...b, author: a.id }),
  afterCreate: async (d) => {
    const roles =
      d.audience?.length && !d.audience.includes("all")
        ? d.audience
        : [
            "student",
            "teacher",
            "hod",
            "parent",
            "admission",
            "finance",
            "librarian",
            "hr",
            "exam_controller",
            "hostel_admin",
            "transport_admin",
            "principal",
          ];
    await notifyRole(roles, {
      title: d.title,
      body: String(d.body).slice(0, 140),
      kind: "announcement",
      link: "/announcements",
    });
  },
});
mount("complaints", {
  resource: "complaints",
  model: M.Complaint,
  search: ["subject"],
  filters: ["status", "priority", "category"],
  populate: [pop("user", "name role")],
  protect: ["responses", "user", "student", "status"],
  sort: "-createdAt",
  scope: (a) =>
    ["student", "parent"].includes(a.role) ? { user: a.id } : null,
  beforeCreate: (b, a) => ({ ...b, user: a.id, student: a.studentId }),
});
mount("approval-requests", {
  resource: "approval-requests",
  model: M.ApprovalRequest,
  search: ["title"],
  filters: ["status", "kind"],
  populate: [pop("requestedBy", "name role"), pop("department", "name")],
  noUpdate: true,
  noDelete: true,
  protect: ["status", "requestedBy", "decidedBy"],
  scope: (a) =>
    ["principal", "super_admin"].includes(a.role)
      ? null
      : { requestedBy: a.id },
  beforeCreate: async (b, a) => ({
    ...b,
    requestedBy: a.id,
    department: b.department || a.departmentId,
  }),
  afterCreate: async (d) => {
    await notifyRole(["principal"], {
      title: "Approval requested",
      body: d.title,
      kind: "approval",
      link: "/approvals",
    });
  },
});
mount("audit-logs", {
  resource: "audit-logs",
  model: M.AuditLog,
  search: ["action", "resource", "path"],
  filters: ["role", "resource", "user", "method"],
  populate: [pop("user", "name email")],
  noCreate: true,
  noUpdate: true,
  noDelete: true,
});
mount("settings", {
  resource: "settings",
  model: M.Setting,
  search: ["key"],
  sort: "key",
  beforeUpdate: async (b: any) => {
    const { resetPolicyCache } = await import("../config/policy");
    resetPolicyCache();
    return b;
  },
  beforeCreate: async (b: any) => {
    const { resetPolicyCache } = await import("../config/policy");
    resetPolicyCache();
    return b;
  },
});
