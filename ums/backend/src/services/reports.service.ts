import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import {
  Student,
  Program,
  Department,
  Application,
  Enrollment,
  Attendance,
  Result,
  Exam,
  Invoice,
  Payment,
  Teacher,
  Course,
  TimetableEntry,
  BookLoan,
  Book,
  HostelRoom,
  Semester,
} from "../models";
import { env } from "../config/env";
import { outstanding } from "./fees.service";
import { attendancePercent } from "./attendance.service";
import { bad } from "../utils/errors";

export interface Report {
  title: string;
  columns: { key: string; label: string }[];
  rows: any[];
  summary?: Record<string, any>;
}
const c = (...p: string[]) =>
  p.map((k) => ({ key: k.split(":")[0], label: k.split(":")[1] || k }));
const gname = async (M: any) =>
  new Map(
    (await M.find().select("name code").lean()).map((x: any) => [
      String(x._id),
      x,
    ]),
  );

export const REPORTS: Record<
  string,
  { roles?: string[]; run: (q: any) => Promise<Report> }
> = {
  "student-enrollment": {
    run: async () => {
      const progs = await gname(Program);
      const sts: any[] = await Student.find().select("program status").lean();
      const m = new Map<string, any>();
      for (const s of sts) {
        const p: any = progs.get(String(s.program));
        const k = p?.name || "Unknown";
        const b = m.get(k) || {
          program: k,
          code: p?.code,
          active: 0,
          graduated: 0,
          other: 0,
          total: 0,
        };
        b.total++;
        if (s.status === "active") b.active++;
        else if (s.status === "graduated") b.graduated++;
        else b.other++;
        m.set(k, b);
      }
      return {
        title: "Student Enrollment by Program",
        columns: c(
          "program:Program",
          "code:Code",
          "active:Active",
          "graduated:Graduated",
          "other:Other",
          "total:Total",
        ),
        rows: [...m.values()],
        summary: { totalStudents: sts.length },
      };
    },
  },
  "admission-statistics": {
    run: async () => {
      const progs = await gname(Program);
      const apps: any[] = await Application.find()
        .select("program status")
        .lean();
      const m = new Map<string, any>();
      for (const a of apps) {
        const k = (progs.get(String(a.program)) as any)?.name || "Unknown";
        const b = m.get(k) || {
          program: k,
          submitted: 0,
          shortlisted: 0,
          offered: 0,
          enrolled: 0,
          rejected: 0,
          total: 0,
        };
        b.total++;
        if (a.status === "rejected") b.rejected++;
        else if (a.status === "enrolled") b.enrolled++;
        else if (a.status === "offered" || a.status === "accepted") b.offered++;
        else if (a.status === "shortlisted") b.shortlisted++;
        else if (a.status !== "draft") b.submitted++;
        m.set(k, b);
      }
      return {
        title: "Admission Statistics",
        columns: c(
          "program:Program",
          "total:Applications",
          "submitted:In process",
          "shortlisted:Shortlisted",
          "offered:Offered/Accepted",
          "enrolled:Enrolled",
          "rejected:Rejected",
        ),
        rows: [...m.values()],
        summary: { applications: apps.length },
      };
    },
  },
  "department-performance": {
    run: async () => {
      const deps = await gname(Department);
      const courses: any[] = await Course.find().select("department").lean();
      const cd = new Map(
        courses.map((x) => [String(x._id), String(x.department)]),
      );
      const enr: any[] = await Enrollment.find({
        status: { $in: ["completed", "failed"] },
      })
        .select("course marks gradePoints status")
        .lean();
      const m = new Map<string, any>();
      for (const e of enr) {
        const d = cd.get(String(e.course));
        if (!d) continue;
        const b = m.get(d) || { n: 0, marks: 0, pts: 0, pass: 0 };
        b.n++;
        b.marks += e.marks || 0;
        b.pts += e.gradePoints || 0;
        if (e.status === "completed") b.pass++;
        m.set(d, b);
      }
      const rows = [...m.entries()].map(([d, b]) => ({
        department: (deps.get(d) as any)?.name,
        results: b.n,
        avgMarks: Math.round((b.marks / b.n) * 100) / 100,
        avgGradePoint: Math.round((b.pts / b.n) * 100) / 100,
        passRate: Math.round((b.pass / b.n) * 10000) / 100,
      }));
      return {
        title: "Department Academic Performance",
        columns: c(
          "department:Department",
          "results:Graded enrollments",
          "avgMarks:Avg marks %",
          "avgGradePoint:Avg grade point",
          "passRate:Pass rate %",
        ),
        rows,
      };
    },
  },
  attendance: {
    run: async (q) => {
      const sem: any = q.semester
        ? { _id: q.semester }
        : await Semester.findOne({ current: true }).lean();
      const rows: any[] = await Attendance.find(
        sem ? { semester: sem._id } : {},
      )
        .select("student course status")
        .lean();
      const m = new Map<string, any>();
      for (const r of rows) {
        const k = `${r.student}|${r.course}`;
        const b = m.get(k) || {
          student: r.student,
          course: r.course,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
        };
        b[r.status]++;
        m.set(k, b);
      }
      const sts = new Map(
        (
          (await Student.find()
            .populate("user", "name")
            .select("regNo user")
            .lean()) as any[]
        ).map((s) => [String(s._id), s]),
      );
      const crs = new Map(
        ((await Course.find().select("code").lean()) as any[]).map((x) => [
          String(x._id),
          x,
        ]),
      );
      const out = [...m.values()]
        .map((b) => ({
          regNo: (sts.get(String(b.student)) as any)?.regNo,
          student: (sts.get(String(b.student)) as any)?.user?.name,
          course: (crs.get(String(b.course)) as any)?.code,
          present: b.present,
          late: b.late,
          absent: b.absent,
          excused: b.excused,
          percent: attendancePercent(b),
        }))
        .sort((a, b) => a.percent - b.percent);
      return {
        title: "Attendance Report (lowest first)",
        columns: c(
          "regNo:Reg No",
          "student:Student",
          "course:Course",
          "present:Present",
          "late:Late",
          "absent:Absent",
          "excused:Excused",
          "percent:Attendance %",
        ),
        rows: out,
      };
    },
  },
  "exam-results": {
    run: async (q) => {
      const exams: any[] = await Exam.find({
        published: true,
        ...(q.semester ? { semester: q.semester } : {}),
      })
        .populate("course", "code")
        .lean();
      const rows: any[] = [];
      for (const e of exams) {
        const rs: any[] = await Result.find({
          exam: e._id,
          status: "published",
        })
          .select("marks")
          .lean();
        if (!rs.length) continue;
        const pct = rs.map((r) => (r.marks / e.totalMarks) * 100);
        rows.push({
          exam: e.title,
          course: e.course?.code,
          students: rs.length,
          average:
            Math.round((pct.reduce((a, b) => a + b, 0) / pct.length) * 100) /
            100,
          highest: Math.round(Math.max(...pct) * 100) / 100,
          lowest: Math.round(Math.min(...pct) * 100) / 100,
          passRate:
            Math.round(
              (pct.filter((p) => p >= 50).length / pct.length) * 10000,
            ) / 100,
        });
      }
      return {
        title: "Examination Results Summary",
        columns: c(
          "exam:Exam",
          "course:Course",
          "students:Students",
          "average:Average %",
          "highest:Highest %",
          "lowest:Lowest %",
          "passRate:Pass rate %",
        ),
        rows,
      };
    },
  },
  financial: {
    run: async () => {
      const invs: any[] = await Invoice.find({ status: { $ne: "cancelled" } })
        .select("total paid status createdAt")
        .lean();
      const pays: any[] = await Payment.find({ status: "completed" })
        .select("amount createdAt method")
        .lean();
      const m = new Map<string, any>();
      for (const i of invs) {
        const k = new Date(i.createdAt).toISOString().slice(0, 7);
        const b = m.get(k) || {
          month: k,
          billed: 0,
          collected: 0,
          outstanding: 0,
        };
        b.billed += i.total;
        b.outstanding += outstanding(i);
        m.set(k, b);
      }
      for (const p of pays) {
        const k = new Date(p.createdAt).toISOString().slice(0, 7);
        const b = m.get(k) || {
          month: k,
          billed: 0,
          collected: 0,
          outstanding: 0,
        };
        b.collected += p.amount;
        m.set(k, b);
      }
      const rows = [...m.values()]
        .sort((a, b) => a.month.localeCompare(b.month))
        .map((r) => ({
          ...r,
          billed: Math.round(r.billed * 100) / 100,
          collected: Math.round(r.collected * 100) / 100,
          outstanding: Math.round(r.outstanding * 100) / 100,
        }));
      return {
        title: "Financial Summary (revenue by month)",
        columns: c(
          "month:Month",
          "billed:Billed",
          "collected:Collected",
          "outstanding:Outstanding",
        ),
        rows,
        summary: {
          totalBilled: rows.reduce((s, r) => s + r.billed, 0),
          totalCollected: rows.reduce((s, r) => s + r.collected, 0),
        },
      };
    },
  },
  "fee-defaulters": {
    run: async () => {
      const invs: any[] = await Invoice.find({
        status: { $in: ["unpaid", "partial", "overdue"] },
        dueDate: { $lt: new Date() },
      })
        .populate({
          path: "student",
          select: "regNo user",
          populate: { path: "user", select: "name email" },
        })
        .lean();
      const rows = invs
        .map((i) => ({
          regNo: i.student?.regNo,
          student: i.student?.user?.name,
          email: i.student?.user?.email,
          invoice: i.invoiceNo,
          dueDate: new Date(i.dueDate).toISOString().slice(0, 10),
          outstanding: outstanding(i),
          daysLate: Math.ceil((Date.now() - +new Date(i.dueDate)) / 864e5),
        }))
        .sort((a, b) => b.outstanding - a.outstanding);
      return {
        title: "Fee Defaulters",
        columns: c(
          "regNo:Reg No",
          "student:Student",
          "email:Email",
          "invoice:Invoice",
          "dueDate:Due date",
          "daysLate:Days late",
          "outstanding:Outstanding",
        ),
        rows,
        summary: {
          totalOutstanding: rows.reduce((s, r) => s + r.outstanding, 0),
        },
      };
    },
  },
  "teacher-workload": {
    run: async () => {
      const ts: any[] = await Teacher.find()
        .populate("user", "name")
        .populate("department", "name")
        .lean();
      const sem: any = await Semester.findOne({ current: true }).lean();
      const tt: any[] = await TimetableEntry.find(
        sem ? { semester: sem._id } : {},
      ).lean();
      const crs: any[] = await Course.find()
        .select("instructors credits")
        .lean();
      const rows = ts.map((t) => {
        const slots = tt.filter((x) => String(x.teacher) === String(t._id));
        const hours = slots.reduce(
          (s, x) =>
            s +
            (+x.end.slice(0, 2) * 60 +
              +x.end.slice(3) -
              (+x.start.slice(0, 2) * 60 + +x.start.slice(3))) /
              60,
          0,
        );
        const cc = crs.filter((x) =>
          (x.instructors || []).map(String).includes(String(t._id)),
        );
        return {
          teacher: t.user?.name,
          department: t.department?.name,
          courses: cc.length,
          credits: cc.reduce((s, x) => s + x.credits, 0),
          weeklyHours: Math.round(hours * 100) / 100,
        };
      });
      return {
        title: "Teacher Workload (current semester)",
        columns: c(
          "teacher:Teacher",
          "department:Department",
          "courses:Courses",
          "credits:Credit hours",
          "weeklyHours:Weekly teaching hours",
        ),
        rows,
      };
    },
  },
  "library-activity": {
    run: async () => {
      const loans: any[] = await BookLoan.find()
        .populate("book", "title")
        .populate("user", "name")
        .lean();
      const m = new Map<string, any>();
      for (const l of loans) {
        const k = l.book?.title || "?";
        const b = m.get(k) || { title: k, loans: 0, overdue: 0, fines: 0 };
        b.loans++;
        if (l.status === "issued" && l.dueDate < new Date()) b.overdue++;
        b.fines += l.fine || 0;
        m.set(k, b);
      }
      const rows = [...m.values()].sort((a, b) => b.loans - a.loans);
      return {
        title: "Library Activity",
        columns: c(
          "title:Book",
          "loans:Times issued",
          "overdue:Currently overdue",
          "fines:Fines",
        ),
        rows,
        summary: {
          totalLoans: loans.length,
          totalBooks: await Book.countDocuments(),
        },
      };
    },
  },
  "hostel-occupancy": {
    run: async () => {
      const rooms: any[] = await HostelRoom.find().lean();
      const m = new Map<string, any>();
      for (const r of rooms) {
        const b = m.get(r.hostel) || {
          hostel: r.hostel,
          rooms: 0,
          capacity: 0,
          occupied: 0,
        };
        b.rooms++;
        b.capacity += r.capacity;
        b.occupied += r.occupied;
        m.set(r.hostel, b);
      }
      const rows = [...m.values()].map((b) => ({
        ...b,
        vacant: b.capacity - b.occupied,
        occupancy: b.capacity
          ? Math.round((b.occupied / b.capacity) * 10000) / 100
          : 0,
      }));
      return {
        title: "Hostel Occupancy",
        columns: c(
          "hostel:Hostel",
          "rooms:Rooms",
          "capacity:Beds",
          "occupied:Occupied",
          "vacant:Vacant",
          "occupancy:Occupancy %",
        ),
        rows,
      };
    },
  },
};
export async function runReport(type: string, q: any = {}) {
  const r = REPORTS[type];
  if (!r)
    throw bad(
      `Unknown report "${type}". Available: ${Object.keys(REPORTS).join(", ")}`,
    );
  return r.run(q);
}
export async function toXlsx(rep: Report): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = env.uni.name;
  const ws = wb.addWorksheet(rep.title.slice(0, 31));
  ws.addRow([env.uni.name]).font = { bold: true, size: 14 };
  ws.addRow([rep.title]).font = { bold: true };
  ws.addRow([
    `Generated ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
  ]);
  ws.addRow([]);
  const hr = ws.addRow(rep.columns.map((x) => x.label));
  hr.font = { bold: true, color: { argb: "FFFFFFFF" } };
  hr.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF102A43" },
    };
  });
  rep.rows.forEach((r) => ws.addRow(rep.columns.map((x) => r[x.key] ?? "")));
  ws.columns.forEach((col) => {
    col.width = 20;
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
export function toPdf(rep: Report): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({
      margin: 36,
      size: "A4",
      layout: rep.columns.length > 5 ? "landscape" : "portrait",
    });
    const bufs: Buffer[] = [];
    doc.on("data", (b) => bufs.push(b));
    doc.on("end", () => resolve(Buffer.concat(bufs)));
    doc.rect(0, 0, doc.page.width, 56).fill("#102A43");
    doc.fillColor("#D4AF37").fontSize(16).text(env.uni.name, 36, 18);
    doc.fillColor("#102A43");
    doc.moveDown(2.5).fontSize(14).text(rep.title, 36);
    doc
      .fontSize(8)
      .fillColor("#52606D")
      .text(
        `Generated ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
      );
    doc.moveDown();
    const w = (doc.page.width - 72) / rep.columns.length;
    let y = doc.y;
    const row = (vals: any[], bold = false) => {
      if (y > doc.page.height - 60) {
        doc.addPage();
        y = 40;
      }
      vals.forEach((v, i) =>
        doc
          .fillColor(bold ? "#102A43" : "#222")
          .font(bold ? "Helvetica-Bold" : "Helvetica")
          .fontSize(8)
          .text(String(v ?? ""), 36 + i * w, y, {
            width: w - 4,
            height: 12,
            ellipsis: true,
          }),
      );
      y += 14;
      if (bold) {
        doc
          .moveTo(36, y - 2)
          .lineTo(doc.page.width - 36, y - 2)
          .strokeColor("#D4AF37")
          .stroke();
      }
    };
    row(
      rep.columns.map((x) => x.label),
      true,
    );
    rep.rows.forEach((r) => row(rep.columns.map((x) => r[x.key])));
    if (!rep.rows.length)
      doc.fillColor("#52606D").text("No data for this report.", 36, y);
    doc.end();
  });
}
export function transcriptPdf(t: any): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 48, size: "A4" });
    const bufs: Buffer[] = [];
    doc.on("data", (b) => bufs.push(b));
    doc.on("end", () => resolve(Buffer.concat(bufs)));
    doc.rect(0, 0, doc.page.width, 70).fill("#102A43");
    doc.fillColor("#D4AF37").fontSize(18).text(env.uni.name, 48, 20);
    doc
      .fontSize(10)
      .fillColor("#fff")
      .text("OFFICIAL ACADEMIC TRANSCRIPT", 48, 46);
    doc
      .fillColor("#102A43")
      .fontSize(11)
      .text(`Name: ${t.student.name}`, 48, 90)
      .text(`Reg No: ${t.student.regNo}`)
      .text(
        `Program: ${t.student.program || ""} (${t.student.programCode || ""})`,
      )
      .text(`Department: ${t.student.department || ""}`)
      .moveDown();
    for (const s of t.semesters) {
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor("#102A43")
        .text(
          `${s.semester}   —   GPA ${s.gpa.toFixed(2)}  (${s.credits} credits)`,
        );
      doc.font("Helvetica").fontSize(9).fillColor("#222");
      s.courses.forEach((c: any) => {
        if (doc.y > 740) doc.addPage();
        doc
          .text(`${c.code}  ${c.title}`, 56, doc.y, {
            continued: true,
            width: 330,
          })
          .text(`  ${c.credits} cr   ${c.grade ?? "-"}   ${c.marks ?? ""}%`, {
            align: "right",
          });
      });
      doc.moveDown(0.6);
    }
    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor("#102A43")
      .text(
        `Cumulative GPA: ${t.cgpa.toFixed(2)}     Credits earned: ${t.creditsEarned}`,
      );
    doc
      .moveDown()
      .font("Helvetica")
      .fontSize(8)
      .fillColor("#52606D")
      .text(
        `Generated ${new Date().toISOString().slice(0, 10)} — valid only with university seal.`,
      );
    doc.end();
  });
}
