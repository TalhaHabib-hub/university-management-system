import {
  Student,
  Teacher,
  Course,
  Application,
  Enrollment,
  Invoice,
  Payment,
  Department,
  Complaint,
  LeaveRequest,
  ApprovalRequest,
  AuditLog,
  Notification,
  Semester,
  Announcement,
  TimetableEntry,
  Attendance,
  Exam,
  Result,
  BookLoan,
  Book,
  HostelRoom,
  HostelApplication,
  Employee,
  Refund,
  TransportRegistration,
  TransportRoute,
  Vehicle,
  User,
  Program,
} from "../models";
import { outstanding } from "./fees.service";
import { summaryByCourse } from "./attendance.service";
import { computeGpa } from "./grading.service";

const stat = (label: string, value: any, hint?: string) => ({
  label,
  value,
  hint,
});
const monthKey = (d: any) => new Date(d).toISOString().slice(0, 7);
const last6 = () => {
  const o: string[] = [];
  const n = new Date();
  for (let i = 5; i >= 0; i--)
    o.push(
      new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - i, 1))
        .toISOString()
        .slice(0, 7),
    );
  return o;
};
async function common(auth: any) {
  const [notifs, ann, sem] = await Promise.all([
    Notification.find({ user: auth.id })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean(),
    Announcement.find({
      $or: [
        { audience: { $size: 0 } },
        { audience: auth.role },
        { audience: "all" },
      ],
    })
      .sort({ pinned: -1, createdAt: -1 })
      .limit(5)
      .lean(),
    Semester.findOne({ current: true }).lean() as any,
  ]);
  const events = ((sem?.events || []) as any[])
    .filter((e) => new Date(e.date) >= new Date(Date.now() - 864e5))
    .sort((a, b) => +new Date(a.date) - +new Date(b.date))
    .slice(0, 5);
  return {
    notifications: notifs,
    announcements: ann,
    events,
    semester: sem
      ? { name: sem.name, startDate: sem.startDate, endDate: sem.endDate }
      : null,
  };
}
const enrollmentTrend = async () => {
  const sts: any[] = await Student.find().select("createdAt").lean();
  const m: Record<string, number> = {};
  sts.forEach((s) => {
    const k = monthKey(s.createdAt);
    m[k] = (m[k] || 0) + 1;
  });
  return last6().map((k) => ({ name: k, value: m[k] || 0 }));
};
const revenueTrend = async () => {
  const pays: any[] = await Payment.find({ status: "completed" })
    .select("amount createdAt")
    .lean();
  const m: Record<string, number> = {};
  pays.forEach((p) => {
    const k = monthKey(p.createdAt);
    m[k] = (m[k] || 0) + p.amount;
  });
  return last6().map((k) => ({
    name: k,
    value: Math.round((m[k] || 0) * 100) / 100,
  }));
};
const deptDistribution = async () => {
  const deps: any[] = await Department.find().select("name code").lean();
  const progs: any[] = await Program.find().select("department").lean();
  const sts: any[] = await Student.find().select("program").lean();
  const pd = new Map(progs.map((p) => [String(p._id), String(p.department)]));
  const cnt: Record<string, number> = {};
  sts.forEach((s) => {
    const d = pd.get(String(s.program));
    if (d) cnt[d] = (cnt[d] || 0) + 1;
  });
  return deps.map((d) => ({ name: d.code, value: cnt[String(d._id)] || 0 }));
};
const appFunnel = async () => {
  const a: any[] = await Application.find().select("status").lean();
  const m: Record<string, number> = {};
  a.forEach((x) => {
    m[x.status] = (m[x.status] || 0) + 1;
  });
  return Object.entries(m).map(([name, value]) => ({
    name: name.replace(/_/g, " "),
    value,
  }));
};

export async function dashboard(auth: any) {
  const base = await common(auth);
  const role = auth.role;
  let stats: any[] = [],
    charts: any = {},
    pending: any[] = [],
    recent: any[] = [],
    quick: any[] = [];
  const fin = async () => {
    const invs: any[] = await Invoice.find({
      status: { $nin: ["cancelled", "refunded"] },
    })
      .select("total paid status")
      .lean();
    return {
      billed: invs.reduce((s, i) => s + i.total, 0),
      collected: invs.reduce((s, i) => s + i.paid, 0),
      due: invs.reduce((s, i) => s + outstanding(i), 0),
      overdue: invs.filter((i) => i.status === "overdue").length,
    };
  };
  if (["super_admin", "principal"].includes(role)) {
    const [students, teachers, courses, depts, apps, f, pendApprovals, leaves] =
      await Promise.all([
        Student.countDocuments({ status: "active" }),
        Teacher.countDocuments(),
        Course.countDocuments({ active: true }),
        Department.countDocuments(),
        Application.countDocuments({
          status: { $in: ["submitted", "under_review"] },
        }),
        fin(),
        ApprovalRequest.find({ status: "pending" })
          .sort({ createdAt: -1 })
          .limit(6)
          .populate("requestedBy", "name role")
          .lean(),
        LeaveRequest.countDocuments({ status: "pending" }),
      ]);
    stats = [
      stat("Active students", students),
      stat("Teachers", teachers),
      stat("Active courses", courses),
      stat("Departments", depts),
      stat("Applications in review", apps),
      stat(
        "Fees collected",
        Math.round(f.collected),
        `of ${Math.round(f.billed)} billed`,
      ),
      stat(
        "Outstanding fees",
        Math.round(f.due),
        `${f.overdue} overdue invoices`,
      ),
      stat("Pending leave requests", leaves),
    ];
    charts = {
      enrollment: await enrollmentTrend(),
      revenue: await revenueTrend(),
      departments: await deptDistribution(),
      admissions: await appFunnel(),
    };
    pending = pendApprovals.map((a: any) => ({
      id: a._id,
      title: a.title,
      by: a.requestedBy?.name,
      kind: a.kind,
      link: "/approvals",
    }));
    recent =
      role === "super_admin"
        ? await AuditLog.find()
            .sort({ createdAt: -1 })
            .limit(8)
            .populate("user", "name")
            .lean()
        : [];
    quick =
      role === "super_admin"
        ? [
            ["Manage users", "/users"],
            ["Departments", "/departments"],
            ["Audit logs", "/audit-logs"],
            ["Settings", "/settings"],
          ]
        : [
            ["Approvals", "/approvals"],
            ["Reports", "/reports"],
            ["Announcements", "/announcements"],
          ];
  } else if (role === "admission") {
    const apps: any[] = await Application.find().select("status").lean();
    const n = (s: string[]) => apps.filter((a) => s.includes(a.status)).length;
    stats = [
      stat("Total applications", apps.length),
      stat("Awaiting review", n(["submitted"])),
      stat("Documents pending", n(["under_review"])),
      stat("Shortlisted", n(["shortlisted"])),
      stat("Offers sent", n(["offered"])),
      stat("Enrolled", n(["enrolled"])),
    ];
    charts = { admissions: await appFunnel() };
    pending = (
      (await Application.find({ status: "submitted" })
        .sort({ createdAt: 1 })
        .limit(8)
        .lean()) as any[]
    ).map((a) => ({
      id: a._id,
      title: `${a.personal?.fullName || "Applicant"} (${a.appNo})`,
      kind: "application",
      link: "/admission/applications",
    }));
    quick = [
      ["Review applications", "/admission/applications"],
      ["Merit lists", "/admission/merit"],
    ];
  } else if (role === "teacher" || role === "hod") {
    const mine: any[] = await Course.find({ instructors: auth.teacherId })
      .select("code title")
      .lean();
    const sem: any = base.semester
      ? await Semester.findOne({ current: true }).lean()
      : null;
    const enr = sem
      ? await Enrollment.countDocuments({
          course: { $in: mine.map((c) => c._id) },
          semester: sem._id,
          status: "enrolled",
        })
      : 0;
    const day = (new Date().getDay() + 6) % 7;
    const slots: any[] = sem
      ? await TimetableEntry.find({
          semester: sem._id,
          teacher: auth.teacherId,
          day,
        })
          .populate("course", "code title")
          .sort({ start: 1 })
          .lean()
      : [];
    const teacher: any = auth.teacherId
      ? await Teacher.findById(auth.teacherId).lean()
      : null;
    stats = [
      stat("My courses", mine.length),
      stat("Enrolled students", enr),
      stat("Today's classes", slots.length),
      stat("Leave balance (days)", teacher?.leaveBalance ?? 0),
    ];
    if (role === "hod" && auth.departmentId) {
      const deptCourses = await Course.countDocuments({
        department: auth.departmentId,
      });
      const deptTeachers = await Teacher.countDocuments({
        department: auth.departmentId,
      });
      const pl = await LeaveRequest.countDocuments({
        department: auth.departmentId,
        status: "pending",
        applicantRole: "teacher",
      });
      stats.push(
        stat("Department courses", deptCourses),
        stat("Department teachers", deptTeachers),
        stat("Leave requests to review", pl),
      );
      pending = (
        (await LeaveRequest.find({
          department: auth.departmentId,
          status: "pending",
          applicantRole: "teacher",
        })
          .populate("applicant", "name")
          .limit(6)
          .lean()) as any[]
      ).map((l) => ({
        id: l._id,
        title: `${l.applicant?.name}: ${l.days} day(s) ${l.type}`,
        kind: "leave",
        link: "/leave",
      }));
    }
    charts = { courses: [] as any[] };
    for (const c of mine)
      charts.courses.push({
        name: c.code,
        value: await Enrollment.countDocuments({
          course: c._id,
          status: "enrolled",
          ...(sem ? { semester: sem._id } : {}),
        }),
      });
    recent = slots.map((s) => ({
      title: `${s.start}-${s.end} ${s.course?.code} ${s.course?.title}`,
      room: s.room,
    }));
    quick = [
      ["Mark attendance", "/attendance"],
      ["Assignments", "/assignments"],
      ["Marks", "/marks"],
      ["Timetable", "/timetable"],
    ];
  } else if (role === "student") {
    const sid = auth.studentId;
    const st: any = sid
      ? await Student.findById(sid).populate("program", "name").lean()
      : null;
    if (!st) {
      stats = [stat("Admission status", "Apply to a program to begin")];
      quick = [["Apply for admission", "/student/admission"]];
    } else {
      const sem: any = await Semester.findOne({ current: true }).lean();
      const enr: any[] = sem
        ? await Enrollment.find({
            student: sid,
            semester: sem._id,
            status: "enrolled",
          })
            .populate("course", "code title credits")
            .lean()
        : [];
      const att = await summaryByCourse(sid);
      const bal = (
        (await Invoice.find({
          student: sid,
          status: { $nin: ["cancelled", "refunded"] },
        })
          .select("total paid")
          .lean()) as any[]
      ).reduce((s, i) => s + outstanding(i), 0);
      const g = await computeGpa(sid);
      const day = (new Date().getDay() + 6) % 7;
      const slots: any[] = sem
        ? await TimetableEntry.find({
            semester: sem._id,
            day,
            course: { $in: enr.map((e) => e.course._id) },
          })
            .populate("course", "code title")
            .sort({ start: 1 })
            .lean()
        : [];
      const overall = att.length
        ? Math.round(att.reduce((s, a) => s + a.percent, 0) / att.length)
        : 100;
      stats = [
        stat("CGPA", g.cgpa.toFixed(2)),
        stat("Credits earned", g.creditsEarned),
        stat(
          "Courses this semester",
          enr.length,
          `${enr.reduce((s, e) => s + e.course.credits, 0)} credits`,
        ),
        stat("Attendance", overall + "%"),
        stat("Outstanding fees", Math.round(bal)),
      ];
      charts = {
        attendance: att.map((a) => ({ name: a.course.code, value: a.percent })),
        gpaTrend: g.semesters.map((s) => ({ name: s.semester, value: s.gpa })),
      };
      recent = slots.map((s) => ({
        title: `${s.start}-${s.end} ${s.course?.code} ${s.course?.title}`,
        room: s.room,
      }));
      pending = att
        .filter((a) => a.belowThreshold)
        .map((a) => ({
          id: a.course._id,
          title: `Low attendance in ${a.course.code}: ${a.percent}%`,
          kind: "attendance",
          link: "/student/attendance",
        }));
      const open = !sem || sem.registrationOpen;
      if (open) quick.push(["Register courses", "/student/registration"]);
      quick.push(
        ["Timetable", "/timetable"],
        ["Fees", "/student/fees"],
        ["Results", "/student/results"],
      );
    }
  } else if (role === "finance") {
    const f = await fin();
    const pr = await Refund.countDocuments({ status: "pending" });
    stats = [
      stat("Total billed", Math.round(f.billed)),
      stat("Collected", Math.round(f.collected)),
      stat("Outstanding", Math.round(f.due)),
      stat("Overdue invoices", f.overdue),
      stat("Refund requests", pr),
    ];
    charts = { revenue: await revenueTrend() };
    pending = (
      (await Refund.find({ status: "pending" })
        .limit(6)
        .populate({
          path: "student",
          populate: { path: "user", select: "name" },
        })
        .lean()) as any[]
    ).map((r) => ({
      id: r._id,
      title: `Refund ${r.amount} for ${r.student?.user?.name}`,
      kind: "refund",
      link: "/finance/refunds",
    }));
    quick = [
      ["Generate invoices", "/finance/invoices"],
      ["Fee structures", "/fee-structures"],
      ["Payroll", "/payroll"],
    ];
  } else if (role === "exam_controller") {
    const exams: any[] = await Exam.find().select("published date").lean();
    const rk = await Result.countDocuments({ status: "submitted" });
    stats = [
      stat("Exams", exams.length),
      stat("Results published", exams.filter((e) => e.published).length),
      stat("Awaiting publication", rk, "submitted marks"),
      stat(
        "Recheck requests",
        await (
          await import("../models")
        ).Recheck.countDocuments({ status: "pending" }),
      ),
    ];
    pending = (
      (await Exam.find({ published: false })
        .sort({ date: 1 })
        .limit(8)
        .populate("course", "code")
        .lean()) as any[]
    ).map((e) => ({
      id: e._id,
      title: `${e.title} (${e.course?.code})`,
      kind: "exam",
      link: "/exams",
    }));
    quick = [
      ["Exams", "/exams"],
      ["Publish results", "/marks"],
      ["Recheck requests", "/rechecks"],
    ];
  } else if (role === "librarian") {
    const books = (await Book.find()
      .select("copies available")
      .lean()) as any[];
    const loans = await BookLoan.countDocuments({ status: "issued" });
    const od = await BookLoan.countDocuments({
      status: "issued",
      dueDate: { $lt: new Date() },
    });
    stats = [
      stat("Titles", books.length),
      stat(
        "Copies",
        books.reduce((s, b) => s + b.copies, 0),
      ),
      stat("On loan", loans),
      stat("Overdue", od),
    ];
    pending = (
      (await BookLoan.find({ status: "issued", dueDate: { $lt: new Date() } })
        .limit(8)
        .populate("book", "title")
        .populate("user", "name")
        .lean()) as any[]
    ).map((l) => ({
      id: l._id,
      title: `${l.book?.title} — ${l.user?.name}`,
      kind: "overdue",
      link: "/library/loans",
    }));
    quick = [
      ["Issue / return", "/library/loans"],
      ["Catalog", "/books"],
    ];
  } else if (role === "hr") {
    stats = [
      stat("Employees", await Employee.countDocuments({ status: "active" })),
      stat("Teachers", await Teacher.countDocuments()),
      stat(
        "Pending leave",
        await LeaveRequest.countDocuments({ status: "pending" }),
      ),
      stat(
        "Open positions",
        await (
          await import("../models")
        ).JobPosting.countDocuments({ status: "open" }),
      ),
    ];
    pending = (
      (await LeaveRequest.find({ status: "pending" })
        .limit(8)
        .populate("applicant", "name")
        .lean()) as any[]
    ).map((l) => ({
      id: l._id,
      title: `${l.applicant?.name}: ${l.days} day(s) ${l.type}`,
      kind: "leave",
      link: "/leave",
    }));
    quick = [
      ["Staff records", "/employees"],
      ["Leave", "/leave"],
      ["Payroll", "/payroll"],
      ["Recruitment", "/job-postings"],
    ];
  } else if (role === "hostel_admin") {
    const rooms: any[] = await HostelRoom.find().lean();
    const cap = rooms.reduce((s, r) => s + r.capacity, 0),
      occ = rooms.reduce((s, r) => s + r.occupied, 0);
    stats = [
      stat("Rooms", rooms.length),
      stat("Beds", cap),
      stat("Occupied", occ),
      stat("Occupancy", cap ? Math.round((occ / cap) * 100) + "%" : "0%"),
      stat(
        "Pending applications",
        await HostelApplication.countDocuments({ status: "pending" }),
      ),
    ];
    pending = (
      (await HostelApplication.find({ status: "pending" })
        .limit(8)
        .populate({
          path: "student",
          populate: { path: "user", select: "name" },
        })
        .lean()) as any[]
    ).map((a) => ({
      id: a._id,
      title: a.student?.user?.name,
      kind: "hostel",
      link: "/hostel/applications",
    }));
    quick = [
      ["Allocate rooms", "/hostel/applications"],
      ["Rooms", "/hostel-rooms"],
    ];
  } else if (role === "transport_admin") {
    stats = [
      stat("Routes", await TransportRoute.countDocuments({ active: true })),
      stat("Vehicles", await Vehicle.countDocuments({ status: "active" })),
      stat(
        "Registered students",
        await TransportRegistration.countDocuments({ status: "active" }),
      ),
    ];
    quick = [
      ["Routes", "/transport-routes"],
      ["Vehicles", "/vehicles"],
      ["Registrations", "/transport-registrations"],
    ];
  } else if (role === "parent") {
    const kids: any[] = await Student.find({
      _id: { $in: auth.childIds || [] },
    })
      .populate("user", "name")
      .lean();
    stats = [];
    for (const k of kids) {
      const att = await summaryByCourse(String(k._id));
      const bal = (
        (await Invoice.find({
          student: k._id,
          status: { $nin: ["cancelled", "refunded"] },
        })
          .select("total paid")
          .lean()) as any[]
      ).reduce((s, i) => s + outstanding(i), 0);
      stats.push(
        stat(`${k.user?.name} — CGPA`, (k.cgpa || 0).toFixed(2)),
        stat(
          `${k.user?.name} — attendance`,
          (att.length
            ? Math.round(att.reduce((s, a) => s + a.percent, 0) / att.length)
            : 100) + "%",
        ),
        stat(`${k.user?.name} — fees due`, Math.round(bal)),
      );
    }
    quick = [
      ["Progress", "/parent/progress"],
      ["Fees", "/parent/fees"],
    ];
  }
  return {
    role,
    stats,
    charts,
    pending,
    recent,
    quickActions: quick.map(([label, to]) => ({ label, to })),
    ...base,
  };
}
