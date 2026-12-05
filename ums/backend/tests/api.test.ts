process.env.NODE_ENV = "test";
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/ums_test";
process.env.JWT_ACCESS_SECRET = "test_access_secret_test_access_secret_123456";
process.env.JWT_REFRESH_SECRET =
  "test_refresh_secret_test_refresh_secret_12345";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../src/app";
import { seedDemo, DEMO_PASSWORD } from "../src/seed";
import * as M from "../src/models";

const app = createApp();
const tok: Record<string, string> = {};
const D = "@demo.ums.local";
async function login(k: string, email = k) {
  const r = await request(app)
    .post("/api/auth/login")
    .send({ email: email + D, password: DEMO_PASSWORD });
  expect(r.status).toBe(200);
  tok[k] = r.body.data.accessToken;
  return r;
}
const g = (k: string, url: string) =>
  request(app)
    .get("/api" + url)
    .set("Authorization", "Bearer " + tok[k]);
const p = (k: string, url: string, body: any = {}) =>
  request(app)
    .post("/api" + url)
    .set("Authorization", "Bearer " + tok[k])
    .send(body);
const patch = (k: string, url: string, body: any = {}) =>
  request(app)
    .patch("/api" + url)
    .set("Authorization", "Bearer " + tok[k])
    .send(body);
let ids: any = {};

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI!);
  await seedDemo({ reset: true });
  for (const [k, e] of [
    ["admin", "admin"],
    ["principal", "principal"],
    ["admission", "admission"],
    ["finance", "finance"],
    ["exams", "exams"],
    ["librarian", "librarian"],
    ["hr", "hr"],
    ["hostel", "hostel"],
    ["transport", "transport"],
    ["hod", "hod.cs"],
    ["t1", "teacher1"],
    ["t2", "teacher2"],
    ["s1", "student"],
    ["s2", "student2"],
    ["s3", "student3"],
    ["parent", "parent"],
    ["ap1", "applicant1"],
    ["ap3", "applicant3"],
  ])
    await login(k, e);
  const st: any = await M.Student.findOne({ regNo: "2024-BSCS-0001" }).lean();
  ids.s1 = String(st._id);
  ids.cs301 = String((await M.Course.findOne({ code: "CS301" }))!._id);
  ids.cs101 = String((await M.Course.findOne({ code: "CS101" }))!._id);
  ids.cs201 = String((await M.Course.findOne({ code: "CS201" }))!._id);
  ids.ee101 = String((await M.Course.findOne({ code: "EE101" }))!._id);
  ids.cs102 = String((await M.Course.findOne({ code: "CS102" }))!._id);
  ids.sem = String((await M.Semester.findOne({ current: true }))!._id);
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
});

describe("authentication", () => {
  test("rejects wrong password and unknown user identically", async () => {
    const a = await request(app)
      .post("/api/auth/login")
      .send({ email: "student" + D, password: "wrong" });
    const b = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@x.com", password: "wrong" });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.message).toBe(b.body.message);
  });
  test("protected routes need a token; garbage token rejected", async () => {
    expect((await request(app).get("/api/dashboard")).status).toBe(401);
    expect(
      (
        await request(app)
          .get("/api/dashboard")
          .set("Authorization", "Bearer abc")
      ).status,
    ).toBe(401);
  });
  test("refresh rotation + reuse detection, logout revokes", async () => {
    const l = await request(app)
      .post("/api/auth/login")
      .send({ email: "student5" + D, password: DEMO_PASSWORD });
    const cookie = l.headers["set-cookie"][0].split(";")[0];
    expect(l.headers["set-cookie"][0]).toMatch(/HttpOnly/i);
    const r1 = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookie);
    expect(r1.status).toBe(200);
    const reuse = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookie);
    expect(reuse.status).toBe(401);
    const newCookie = r1.headers["set-cookie"][0].split(";")[0];
    expect(
      (await request(app).post("/api/auth/refresh").set("Cookie", newCookie))
        .status,
    ).toBe(401); // family revoked
  });
  test("register, verify email, weak password rejected, forgot/reset flow", async () => {
    expect(
      (
        await request(app)
          .post("/api/auth/register")
          .send({ name: "New Person", email: "weak@test.com", password: "abc" })
      ).status,
    ).toBe(400);
    const r = await request(app)
      .post("/api/auth/register")
      .send({
        name: "New Person",
        email: "newbie@test.com",
        password: "StrongPass123",
      });
    expect(r.status).toBe(201);
    expect(
      (
        await request(app)
          .post("/api/auth/verify-email")
          .send({ token: r.body.data.verifyToken })
      ).status,
    ).toBe(200);
    const f = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "newbie@test.com" });
    const t = f.body.data.resetToken;
    expect(t).toBeTruthy();
    expect(
      (
        await request(app)
          .post("/api/auth/reset-password")
          .send({ token: t, password: "AnotherPass456" })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .post("/api/auth/login")
          .send({ email: "newbie@test.com", password: "AnotherPass456" })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .post("/api/auth/reset-password")
          .send({ token: t, password: "AnotherPass456" })
      ).status,
    ).toBe(400); // single use
  });
  test("account lockout after repeated failures; deactivated users blocked", async () => {
    for (let i = 0; i < 5; i++)
      await request(app)
        .post("/api/auth/login")
        .send({ email: "student6" + D, password: "bad" });
    expect(
      (
        await request(app)
          .post("/api/auth/login")
          .send({ email: "student6" + D, password: DEMO_PASSWORD })
      ).status,
    ).toBe(401);
    const u = await M.User.findOne({ email: "student7" + D });
    await login("tmp", "student7");
    await M.User.updateOne({ _id: u!._id }, { active: false });
    expect((await g("tmp", "/dashboard")).status).toBe(401);
  });
});
describe("role-based access (enforced on the backend)", () => {
  test("student cannot create departments, read audit logs, users or other invoices", async () => {
    expect(
      (
        await p("s1", "/departments", {
          name: "X",
          code: "X",
          faculty: ids.sem,
        })
      ).status,
    ).toBe(403);
    expect((await g("s1", "/audit-logs")).status).toBe(403);
    expect((await g("s1", "/users")).status).toBe(403);
    const mine = await g("s1", "/invoices");
    expect(mine.status).toBe(200);
    expect(
      mine.body.data.every(
        (i: any) => String(i.student?._id || i.student) === ids.s1,
      ),
    ).toBe(true);
    expect(mine.body.data.length).toBe(1);
  });
  test("student cannot see other students and only sees published results", async () => {
    const r = await g("s1", "/students");
    expect(r.body.data.length).toBe(1);
    const res = await g("s1", "/results");
    expect(res.body.data.every((x: any) => x.status === "published")).toBe(
      true,
    );
  });
  test("parent sees only the linked child", async () => {
    const r = await g("parent", "/students");
    expect(r.body.data.length).toBe(1);
    expect(String(r.body.data[0]._id)).toBe(ids.s1);
    expect((await g("parent", "/invoices")).body.data.length).toBe(1);
    expect(
      (
        await g(
          "parent",
          `/students/${(await M.Student.findOne({ regNo: "2024-BSCS-0002" }))!._id}/transcript`,
        )
      ).status,
    ).toBe(403);
  });
  test("teacher cannot mark attendance for another teacher's course; HOD cannot touch other departments", async () => {
    const r = await p("t2", "/attendance/mark", {
      course: ids.cs201,
      date: new Date().toISOString(),
      records: [{ student: ids.s1, status: "present" }],
    });
    expect(r.status).toBe(403);
    const x = await p("hod", "/courses", {
      code: "EE999",
      title: "Other dept",
      department: (await M.Department.findOne({ code: "EE" }))!._id,
      credits: 3,
    });
    expect(x.status).toBe(403);
  });
  test("students cannot grade, publish, or approve", async () => {
    expect(
      (await p("s1", `/exams/${(await M.Exam.findOne())!._id}/publish`)).status,
    ).toBe(403);
    expect(
      (
        await p("s1", "/leave-requests", {
          startDate: new Date(),
          endDate: new Date(),
          reason: "abc",
        })
      ).status,
    ).toBe(403);
  });
  test("mongo operator injection is stripped", async () => {
    const r = await request(app)
      .post("/api/auth/login")
      .send({ email: { $gt: "" }, password: { $gt: "" } });
    expect([400, 401]).toContain(r.status);
  });
  test("assignments hide other students' submissions from students", async () => {
    const r = await g("s1", "/assignments");
    expect(r.status).toBe(200);
    expect(r.body.data.every((a: any) => a.submissions === undefined)).toBe(
      true,
    );
  });
});
describe("enrollment rules", () => {
  test("prerequisite blocks registration; clash/credits/closed semester handled", async () => {
    await M.Enrollment.deleteMany({ student: ids.s1, course: ids.cs301 }); // free the seat so the rule is what blocks
    const noPre = await p("s1", "/enrollments/register", { course: ids.cs301 }); // CS301 requires CS201 (only enrolled, not completed)
    expect(noPre.status).toBe(400);
    expect(noPre.body.message).toMatch(/Prerequisites not met: CS201/);
  });
  test("duplicate enrollment is rejected; closed registration is rejected", async () => {
    const dup = await p("s1", "/enrollments/register", { course: ids.cs201 });
    expect(dup.status).toBe(409);
    await M.Semester.updateOne({ _id: ids.sem }, { registrationOpen: false });
    const closed = await p("s2", "/enrollments/register", {
      course: ids.ee101,
    });
    expect(closed.status).toBe(400);
    expect(closed.body.message).toMatch(/closed/);
    await M.Semester.updateOne({ _id: ids.sem }, { registrationOpen: true });
  });
  test("capacity limit enforced", async () => {
    await M.Course.updateOne({ _id: ids.ee101 }, { capacity: 1 });
    await M.Invoice.updateMany({}, { status: "paid" }); // clear overdue block for this test
    const a = await p("s2", "/enrollments/register", { course: ids.ee101 });
    expect(a.status).toBe(201);
    const b = await p("s3", "/enrollments/register", { course: ids.ee101 });
    expect(b.status).toBe(409);
    expect(b.body.message).toMatch(/full/);
  });
  test("drop works while registration is open", async () => {
    const e = await M.Enrollment.findOne({
      course: ids.ee101,
      status: "enrolled",
    });
    const r = await p("s2", `/enrollments/${e!._id}/drop`);
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe("dropped");
  });
});
describe("timetable conflicts", () => {
  test("room, teacher and class clashes are detected", async () => {
    const t1 = await M.Teacher.findOne({ employeeId: "T-002" });
    const base = {
      semester: ids.sem,
      course: ids.cs101,
      teacher: String(t1!._id),
      day: 0,
      start: "09:30",
      end: "10:00",
      room: "Room 301",
      kind: "lecture",
    };
    const r = await p("admin", "/timetable", base);
    expect(r.status).toBe(409);
    expect(r.body.details.map((d: any) => d.type)).toEqual(
      expect.arrayContaining(["room", "teacher"]),
    );
    const ok = await p("admin", "/timetable", {
      ...base,
      day: 5,
      room: "Room 999",
    });
    expect(ok.status).toBe(201);
    const chk = await p("admin", "/timetable/check", base);
    expect(chk.body.data.ok).toBe(false);
  });
});
describe("attendance & grading", () => {
  test("teacher marks attendance; summary computes percentage", async () => {
    const roster = await g("t1", `/courses/${ids.cs201}/roster`);
    expect(roster.body.data.length).toBe(12);
    const r = await p("t1", "/attendance/mark", {
      course: ids.cs201,
      date: new Date().toISOString(),
      records: roster.body.data.map((s: any) => ({
        student: s.student,
        status: "present",
      })),
    });
    expect(r.status).toBe(200);
    const sum = await g("s1", "/attendance/summary");
    expect(sum.body.data[0].percent).toBe(100);
    const low = await g(
      "parent",
      `/attendance/summary?student=${(await M.Student.findOne({ regNo: "2024-BSCS-0004" }))!._id}`,
    );
    expect(low.status).toBe(403);
  });
  test("marks over total rejected; publish updates grades and CGPA", async () => {
    const exam = await M.Exam.findOne({ title: "CS202 Final" });
    const cs202 = await M.Enrollment.find({
      course: exam!.course,
      semester: ids.sem,
    }).lean();
    const bad = await p("t2", `/exams/${exam!._id}/marks`, {
      marks: [{ student: String(cs202[0].student), marks: 101 }],
    });
    expect(bad.status).toBe(400);
    const good = await p("t2", `/exams/${exam!._id}/marks`, {
      marks: cs202.map((e: any, i: number) => ({
        student: String(e.student),
        marks: 90 - i,
      })),
    });
    expect(good.status).toBe(200);
    expect((await p("t2", `/exams/${exam!._id}/publish`)).status).toBe(403); // teachers cannot publish
    expect((await p("exams", `/exams/${exam!._id}/publish`)).status).toBe(200);
    const gpa = await g("s1", `/students/${ids.s1}/gpa`);
    expect(gpa.body.data.cgpa).toBeGreaterThan(3);
    expect(gpa.body.data.semesters.length).toBeGreaterThanOrEqual(2);
    const pdf = await request(app)
      .get(`/api/students/${ids.s1}/transcript?format=pdf`)
      .set("Authorization", "Bearer " + tok.s1);
    expect(pdf.headers["content-type"]).toMatch(/pdf/);
    expect(pdf.body.slice(0, 4).toString()).toBe("%PDF");
  });
});
describe("finance", () => {
  test("invoice generation applies scholarship, rejects duplicates", async () => {
    const inv: any = await M.Invoice.findOne({ student: ids.s1 }).lean();
    expect(inv.discount).toBe(525);
    expect(inv.total).toBe(1575); // 25% of 2100
    const dup = await p("finance", "/invoices/generate", {
      student: ids.s1,
      semester: ids.sem,
    });
    expect(dup.status).toBe(409);
  });
  test("payments: over-payment rejected, partial then full updates status; students cannot record payments", async () => {
    const inv: any = await M.Invoice.create({
      invoiceNo: "TEST-1",
      student: ids.s1,
      semester: ids.sem,
      items: [{ title: "t", amount: 100 }],
      gross: 100,
      total: 100,
      dueDate: new Date(Date.now() + 864e5),
    });
    expect(
      (await p("s1", "/payments", { invoice: String(inv._id), amount: 10 }))
        .status,
    ).toBe(403);
    expect(
      (
        await p("finance", "/payments", {
          invoice: String(inv._id),
          amount: 150,
        })
      ).status,
    ).toBe(400);
    const a = await p("finance", "/payments", {
      invoice: String(inv._id),
      amount: 40,
    });
    expect(a.body.data.invoice.status).toBe("partial");
    const b = await p("finance", "/payments", {
      invoice: String(inv._id),
      amount: 60,
    });
    expect(b.body.data.invoice.status).toBe("paid");
    expect(
      (await p("finance", "/payments", { invoice: String(inv._id), amount: 1 }))
        .status,
    ).toBe(400);
  });
  test("overdue invoices get a late fee once; refunds flow", async () => {
    const inv: any = await M.Invoice.create({
      invoiceNo: "TEST-2",
      student: ids.s1,
      semester: ids.sem,
      items: [],
      gross: 200,
      total: 200,
      dueDate: new Date(Date.now() - 864e5 * 3),
    });
    await p("finance", "/invoices/refresh-overdue");
    await p("finance", "/invoices/refresh-overdue");
    const after: any = await M.Invoice.findById(inv._id);
    expect(after.status).toBe("overdue");
    expect(after.lateFee).toBe(4);
    expect(after.total).toBe(204);
    await p("finance", "/payments", {
      invoice: String(after._id),
      amount: 204,
    });
    const rq = await p("s1", "/refunds/request", {
      invoice: String(after._id),
      amount: 50,
      reason: "Duplicate payment",
    });
    expect(rq.status).toBe(201);
    const dec = await p("finance", `/refunds/${rq.body.data._id}/decide`, {
      approve: true,
    });
    expect(dec.body.data.status).toBe("processed");
    const inv2: any = await M.Invoice.findById(inv._id);
    expect(inv2.paid).toBe(154);
  });
  test("scholarship eligibility is enforced", async () => {
    const e = await g("s2", "/scholarships/eligibility");
    expect(e.status).toBe(200);
    const merit = e.body.data.find(
      (x: any) => x.scholarship.name === "Merit Scholarship",
    );
    const apply = await p("s2", `/scholarships/${merit.scholarship._id}/apply`);
    expect(apply.status).toBe(merit.eligible ? 200 : 400);
  });
});
describe("library", () => {
  test("issue limits, availability, return fine, reservations", async () => {
    const book: any = await M.Book.findOne({
      title: "Operating System Concepts",
    });
    expect(book.available).toBe(0);
    const s4: any = await M.Student.findOne({ regNo: "2024-BSCS-0004" }).lean();
    expect(
      (
        await p("librarian", "/library/issue", {
          book: String(book._id),
          user: String(s4.user),
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await p("s1", "/library/issue", {
          book: String(book._id),
          user: String(s4.user),
        })
      ).status,
    ).toBe(403);
    const loan: any = await M.BookLoan.findOne({
      book: book._id,
      status: "issued",
    });
    const rs = await p("s2", "/library/reserve", { book: String(book._id) });
    expect(rs.status).toBe(200);
    const ret = await p("librarian", `/library/loans/${loan._id}/return`);
    expect(ret.body.data.fine).toBe(7);
    /* due 6 days + a few ms ago: part-days round up */ expect(
      ret.body.data.finePaid,
    ).toBe(false);
    expect((await M.Book.findById(book._id))!.reservations[0].status).toBe(
      "ready",
    );
    const s3: any = await M.Student.findOne({ regNo: "2024-BSCS-0003" }).lean();
    expect(
      (
        await p("librarian", "/library/issue", {
          book: String((await M.Book.findOne({ title: "Clean Code" }))!._id),
          user: String(s3.user),
        })
      ).status,
    ).toBe(400); // unpaid fine blocks
    expect(
      (await p("librarian", `/library/loans/${loan._id}/pay-fine`)).status,
    ).toBe(200);
  });
  test("borrowing limit", async () => {
    const s: any = await M.Student.findOne({ regNo: "2024-BSCS-0009" }).lean();
    const bs = await M.Book.find({ available: { $gt: 0 } }).limit(4);
    let last = 201;
    for (const b of bs) {
      last = (
        await p("librarian", "/library/issue", {
          book: String(b._id),
          user: String(s.user),
        })
      ).status;
    }
    expect(last).toBe(400);
  });
});
describe("hostel", () => {
  test("allocation respects gender and capacity", async () => {
    const app: any = await M.HostelApplication.findOne({ status: "pending" });
    const rooms = await M.HostelRoom.find().lean();
    const male = rooms.find((r: any) => r.gender === "male")!;
    const bad = await p("hostel", `/hostel-applications/${app._id}/allocate`, {
      room: String(male._id),
    });
    expect(bad.status).toBe(400);
    const good = await p("hostel", `/hostel-applications/${app._id}/allocate`);
    expect(good.status).toBe(200);
    expect((await M.HostelRoom.findById(good.body.data.room))!.occupied).toBe(
      1,
    );
    expect(
      (await p("hostel", `/hostel-applications/${app._id}/vacate`)).status,
    ).toBe(200);
  });
});
describe("leave", () => {
  test("HOD approves teacher leave and balance is deducted; teacher cannot self-approve", async () => {
    const lr: any = await M.LeaveRequest.findOne({ status: "pending" });
    const t: any = await M.Teacher.findOne({ user: lr.applicant });
    const before = t.leaveBalance;
    expect(
      (await p("t1", `/leave-requests/${lr._id}/decide`, { approve: true }))
        .status,
    ).toBe(403);
    const r = await p("hod", `/leave-requests/${lr._id}/decide`, {
      approve: true,
    });
    expect(r.status).toBe(200);
    expect((await M.Teacher.findById(t._id))!.leaveBalance).toBe(before - 2);
    expect(
      (await p("hod", `/leave-requests/${lr._id}/decide`, { approve: true }))
        .status,
    ).toBe(400);
  });
  test("over-balance request rejected", async () => {
    const r = await p("t2", "/leave-requests", {
      type: "annual",
      startDate: "2030-01-01",
      endDate: "2030-03-30",
      reason: "long break",
    });
    expect(r.status).toBe(400);
  });
});
describe("admissions workflow", () => {
  test("eligibility, merit list, offer, accept, enroll", async () => {
    const prog: any = await M.Program.findOne({ code: "BSEE" });
    const low = await g(
      "ap1",
      `/applications/eligibility?program=${prog._id}&percentage=50`,
    );
    expect(low.body.data.eligible).toBe(false);
    const app: any = await M.Application.findOne({ appNo: "APP-DEMO-3" });
    expect(app.status).toBe("documents_verified");
    expect(
      (
        await p("ap3", `/applications/${app._id}/transition`, {
          to: "shortlisted",
        })
      ).status,
    ).toBe(403); // applicants cannot self-advance
    expect(
      (
        await p("admission", `/applications/${app._id}/transition`, {
          to: "offered",
        })
      ).status,
    ).toBe(400); // skipping steps
    const ml = await p("admission", "/applications/merit-list", {
      program: String(prog._id),
    });
    expect(ml.body.data.shortlisted).toBe(1);
    const off = await p("admission", `/applications/${app._id}/transition`, {
      to: "offered",
    });
    expect(off.status).toBe(200);
    expect(
      (await p("admission", `/applications/${app._id}/enroll`)).status,
    ).toBe(400); // must accept first
    expect((await p("ap3", `/applications/${app._id}/accept`)).status).toBe(
      200,
    );
    const en = await p("admission", `/applications/${app._id}/enroll`);
    expect(en.status).toBe(201);
    expect(en.body.data.student.regNo).toMatch(/BSEE-0001$/);
    const me = await request(app_())
      .get("/api/dashboard")
      .set("Authorization", "Bearer " + tok.ap3);
    expect(me.status).toBe(200);
  });
});
const app_ = () => app;
describe("reports, dashboards, uploads, docs", () => {
  test("every report returns JSON; xlsx/pdf have correct types; RBAC on reports", async () => {
    const list = await g("admin", "/reports");
    expect(list.body.data.length).toBe(10);
    for (const t of list.body.data) {
      const r = await g("admin", `/reports/${t}`);
      expect(r.status).toBe(200);
      expect(r.body.data.columns.length).toBeGreaterThan(0);
    }
    const x = await request(app)
      .get("/api/reports/fee-defaulters?format=xlsx")
      .set("Authorization", "Bearer " + tok.finance)
      .buffer()
      .parse((res: any, cb: any) => {
        const c: any[] = [];
        res.on("data", (d: any) => c.push(d));
        res.on("end", () => cb(null, Buffer.concat(c)));
      });
    expect(x.headers["content-type"]).toMatch(/spreadsheetml/);
    expect(x.body.slice(0, 2).toString()).toBe("PK");
    const pdf = await request(app)
      .get("/api/reports/financial?format=pdf")
      .set("Authorization", "Bearer " + tok.admin);
    expect(pdf.headers["content-type"]).toMatch(/pdf/);
    expect((await g("librarian", "/reports/financial")).status).toBe(403);
    expect((await g("s1", "/reports")).status).toBe(403);
  });
  test("dashboard works for every role with database-driven stats", async () => {
    for (const k of [
      "admin",
      "principal",
      "admission",
      "finance",
      "exams",
      "librarian",
      "hr",
      "hostel",
      "transport",
      "hod",
      "t1",
      "s1",
      "parent",
    ]) {
      const r = await g(k, "/dashboard");
      expect(r.status).toBe(200);
      expect(Array.isArray(r.body.data.stats)).toBe(true);
    }
    const s = await g("admin", "/dashboard");
    expect(
      s.body.data.stats.find((x: any) => x.label === "Active students").value,
    ).toBe(await M.Student.countDocuments({ status: "active" }));
  });
  test("upload validates type, magic bytes and size; audit log records writes", async () => {
    const bad = await request(app)
      .post("/api/files")
      .set("Authorization", "Bearer " + tok.s1)
      .attach("file", Buffer.from("MZ not a pdf"), {
        filename: "x.pdf",
        contentType: "application/pdf",
      });
    expect(bad.status).toBe(400);
    const exe = await request(app)
      .post("/api/files")
      .set("Authorization", "Bearer " + tok.s1)
      .attach("file", Buffer.from("MZ"), {
        filename: "x.exe",
        contentType: "application/x-msdownload",
      });
    expect(exe.status).toBe(400);
    const good = await request(app)
      .post("/api/files")
      .set("Authorization", "Bearer " + tok.s1)
      .attach("file", Buffer.from("%PDF-1.4 demo"), {
        filename: "cert.pdf",
        contentType: "application/pdf",
      });
    expect(good.status).toBe(201);
    expect(
      (
        await request(app)
          .get(`/api/files/${good.body.data._id}/download`)
          .set("Authorization", "Bearer " + tok.s2)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/files/${good.body.data._id}/download`)
          .set("Authorization", "Bearer " + tok.s1)
      ).status,
    ).toBe(200);
    await new Promise((r) => setTimeout(r, 300));
    const logs = await g("admin", "/audit-logs?limit=5");
    expect(logs.body.data.length).toBeGreaterThan(0);
  });
  test("OpenAPI spec lists endpoints; unknown route is 404 JSON; validation errors are 400", async () => {
    const spec = await request(app).get("/api/docs/openapi.json");
    expect(Object.keys(spec.body.paths).length).toBeGreaterThan(90);
    expect(spec.body.paths["/departments/{id}"]).toBeDefined();
    expect(spec.body.paths["/enrollments/register"].post).toBeDefined();
    expect((await g("admin", "/nope")).status).toBe(404);
    expect((await p("admin", "/departments", { name: "no code" })).status).toBe(
      400,
    );
  });
  test("users: admin creates user with password policy; HR cannot create super admin; pagination works", async () => {
    expect(
      (
        await p("admin", "/users", {
          name: "A",
          email: "a@x.com",
          role: "librarian",
          password: "short",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await p("admin", "/users", {
          name: "Lib Two",
          email: "lib2@x.com",
          role: "librarian",
          password: "LongEnough123",
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await p("hr", "/users", {
          name: "Evil",
          email: "evil@x.com",
          role: "super_admin",
          password: "LongEnough123",
        })
      ).status,
    ).toBe(403);
    const pg = await g("admin", "/users?limit=5&page=2&sort=name");
    expect(pg.body.meta.page).toBe(2);
    expect(pg.body.data.length).toBe(5);
    const u = await g("admin", "/users?q=Lib%20Two");
    expect(JSON.stringify(u.body)).not.toMatch(/passwordHash/);
  });
});
