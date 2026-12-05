// DEMO DATA ONLY. Creates clearly labelled demo accounts (@demo.ums.local) and sample records.
// Refuses to run when NODE_ENV=production. Programs/fees below are placeholders — replace with your own.
import mongoose from "mongoose";
import { env, assertSecrets } from "./config/env";
import * as M from "./models";
import { hash } from "./services/auth.service";
import { submitMarks, publishResults } from "./services/grading.service";
import * as fees from "./services/fees.service";
import * as adm from "./services/admission.service";

export const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "DemoPass#2025";
const D = "@demo.ums.local";
const day = (n: number) => new Date(Date.now() + n * 864e5);

export async function seedDemo(opts: { reset?: boolean } = {}) {
  if (env.nodeEnv === "production")
    throw new Error("Refusing to seed demo data in production");
  if (opts.reset)
    await Promise.all(
      Object.values(mongoose.models).map((m) => m.deleteMany({})),
    );
  else if (await M.User.exists({ email: "admin" + D })) {
    console.log("Demo data already present (use --reset to recreate)");
    return;
  }
  const pw = await hash(DEMO_PASSWORD);
  const mk = (name: string, email: string, role: string, extra: any = {}) =>
    M.User.create({
      name,
      email: email + D,
      role,
      passwordHash: pw,
      emailVerified: true,
      demo: true,
      ...extra,
    });

  const campus: any = await M.Campus.create({
    name: "Main Campus",
    code: "MAIN",
    city: "[YOUR_CITY]",
    address: "[YOUR_ADDRESS]",
  });
  const fCS: any = await M.Faculty.create({
    name: "Faculty of Computing & Engineering",
    code: "FCE",
    campus: campus._id,
  });
  const fBus: any = await M.Faculty.create({
    name: "Faculty of Management Sciences",
    code: "FMS",
    campus: campus._id,
  });
  const dCS: any = await M.Department.create({
    name: "Computer Science",
    code: "CS",
    faculty: fCS._id,
  });
  const dEE: any = await M.Department.create({
    name: "Electrical Engineering",
    code: "EE",
    faculty: fCS._id,
  });
  const dBA: any = await M.Department.create({
    name: "Business Administration",
    code: "BA",
    faculty: fBus._id,
  });
  const pCS: any = await M.Program.create({
    name: "BS Computer Science",
    code: "BSCS",
    department: dCS._id,
    seats: 40,
    totalCredits: 130,
  });
  const pEE: any = await M.Program.create({
    name: "BS Electrical Engineering",
    code: "BSEE",
    department: dEE._id,
    seats: 30,
    minPercentage: 60,
  });
  const pBA: any = await M.Program.create({
    name: "BBA",
    code: "BBA",
    department: dBA._id,
    seats: 40,
  });
  const ay: any = await M.AcademicYear.create({
    name: "2025-2026",
    startDate: day(-120),
    endDate: day(240),
    current: true,
  });
  const sem: any = await M.Semester.create({
    name: "Fall 2025",
    academicYear: ay._id,
    term: "fall",
    startDate: day(-100),
    endDate: day(60),
    registrationOpen: true,
    current: true,
    events: [
      { title: "Midterm exams begin", date: day(10), kind: "exam" },
      { title: "Fee submission deadline", date: day(20), kind: "finance" },
      { title: "Convocation rehearsal", date: day(45) },
    ],
  });
  const prevSem: any = await M.Semester.create({
    name: "Spring 2025",
    academicYear: ay._id,
    term: "spring",
    startDate: day(-300),
    endDate: day(-150),
  });

  const adminU: any = await mk("Demo Super Admin", "admin", "super_admin");
  await mk("Demo Vice Chancellor", "principal", "principal");
  await mk("Demo Admission Officer", "admission", "admission");
  await mk("Demo Finance Officer", "finance", "finance");
  await mk("Demo Exam Controller", "exams", "exam_controller");
  await mk("Demo Librarian", "librarian", "librarian");
  await mk("Demo HR Officer", "hr", "hr");
  await mk("Demo Hostel Warden", "hostel", "hostel_admin");
  await mk("Demo Transport Officer", "transport", "transport_admin");

  const tUsers: any[] = [
    await mk("Dr. Amina Rahman", "hod.cs", "hod"),
    await mk("Prof. Daniel Okafor", "teacher1", "teacher"),
    await mk("Dr. Priya Nair", "teacher2", "teacher"),
    await mk("Mr. Samuel Lee", "teacher3", "teacher"),
  ];
  const teachers: any[] = [];
  const tdefs: [number, string, any][] = [
    [0, "T-001", dCS],
    [1, "T-002", dCS],
    [2, "T-003", dCS],
    [3, "T-004", dEE],
  ];
  for (const [i, id, dep] of tdefs)
    teachers.push(
      await M.Teacher.create({
        user: tUsers[i]._id,
        employeeId: id,
        department: dep._id,
        designation: i === 0 ? "Professor" : "Lecturer",
        salary: 3000 + i * 300,
        joinDate: day(-1000),
      }),
    );
  await M.Department.updateOne({ _id: dCS._id }, { head: teachers[0]._id });
  for (const t of teachers)
    await M.Employee.create({
      user: t.user,
      name: (tUsers.find((u) => String(u._id) === String(t.user)) as any).name,
      employeeId: "E" + t.employeeId,
      department: t.department,
      position: "Faculty",
      category: "academic",
      baseSalary: t.salary,
      allowances: 200,
      deductions: 100,
      joinDate: t.joinDate,
    });

  const C = async (
    code: string,
    title: string,
    dep: any,
    credits: number,
    inst: any[],
    pre: any[] = [],
  ) =>
    M.Course.create({
      code,
      title,
      department: dep._id,
      credits,
      instructors: inst.map((t) => t._id),
      prerequisites: pre.map((c) => c._id),
      capacity: 30,
      semester: sem._id,
    });
  const cs101: any = await C("CS101", "Programming Fundamentals", dCS, 3, [
    teachers[1],
  ]);
  const cs102: any = await C("CS102", "Discrete Mathematics", dCS, 3, [
    teachers[2],
  ]);
  const cs201: any = await C(
    "CS201",
    "Data Structures",
    dCS,
    4,
    [teachers[1]],
    [cs101],
  );
  const cs202: any = await C(
    "CS202",
    "Database Systems",
    dCS,
    3,
    [teachers[2]],
    [cs101],
  );
  const cs301: any = await C(
    "CS301",
    "Operating Systems",
    dCS,
    3,
    [teachers[0]],
    [cs201],
  );
  const ee101: any = await C("EE101", "Circuit Analysis", dEE, 3, [
    teachers[3],
  ]);
  const hum: any = await C("HU101", "Technical Writing", dCS, 2, [teachers[0]]);
  const slots: [any, any, number, string, string, string][] = [
    [cs201, teachers[1], 0, "09:00", "10:30", "Room 301"],
    [cs202, teachers[2], 0, "11:00", "12:30", "Room 204"],
    [cs301, teachers[0], 1, "09:00", "10:30", "Room 302"],
    [hum, teachers[0], 1, "11:00", "12:00", "Room 105"],
    [cs201, teachers[1], 2, "09:00", "10:30", "Lab 1"],
    [cs202, teachers[2], 3, "09:00", "10:30", "Room 204"],
    [cs101, teachers[1], 3, "11:00", "12:30", "Room 301"],
    [cs102, teachers[2], 4, "09:00", "10:30", "Room 205"],
  ];
  for (const [c, t, d, s, e, r] of slots)
    await M.TimetableEntry.create({
      semester: sem._id,
      course: c._id,
      teacher: t._id,
      program: pCS._id,
      day: d,
      start: s,
      end: e,
      room: r,
    });

  const names = [
    "Ayesha Khan",
    "Bilal Ahmed",
    "Chen Wei",
    "Diana Rossi",
    "Emre Yildiz",
    "Fatima Zahra",
    "George Mensah",
    "Hana Suzuki",
    "Ibrahim Musa",
    "Julia Novak",
    "Kareem Saleh",
    "Lina Haddad",
  ];
  const students: any[] = [];
  for (let i = 0; i < names.length; i++) {
    const u: any = await mk(
      names[i],
      i === 0 ? "student" : `student${i + 1}`,
      "student",
    );
    students.push(
      await M.Student.create({
        user: u._id,
        regNo: `2024-BSCS-${String(i + 1).padStart(4, "0")}`,
        program: pCS._id,
        department: dCS._id,
        campus: campus._id,
        batchYear: 2024,
        currentSemester: 3,
        gender: [0, 3, 5, 7, 9, 11].includes(i) ? "female" : "male",
        familyIncome: i % 3 === 0 ? 20000 : 60000,
        dob: new Date(2005, i % 12, 10 + i),
      }),
    );
  }
  const pUser: any = await mk(
    "Demo Parent (guardian of Ayesha Khan)",
    "parent",
    "parent",
  );
  const par: any = await M.Parent.create({
    user: pUser._id,
    children: [students[0]._id],
    relation: "Father",
  });
  await M.Student.updateOne({ _id: students[0]._id }, { parents: [par._id] });

  // previous semester history so prerequisites and CGPA are real
  const pExam = async (c: any, marksFor: (i: number) => number) => {
    const e: any = await M.Exam.create({
      title: `${c.code} Final`,
      course: c._id,
      semester: prevSem._id,
      type: "final",
      date: day(-160),
      totalMarks: 100,
      weight: 100,
    });
    for (let i = 0; i < students.length; i++)
      await M.Enrollment.create({
        student: students[i]._id,
        course: c._id,
        semester: prevSem._id,
        credits: c.credits,
      });
    await submitMarks(
      String(e._id),
      students.map((s, i) => ({ student: String(s._id), marks: marksFor(i) })),
      String(adminU._id),
    );
    await publishResults(String(e._id));
  };
  await pExam(cs101, (i) => 92 - i * 4);
  await pExam(cs102, (i) => 85 - i * 3);
  // current semester enrollments
  for (let i = 0; i < students.length; i++)
    for (const c of [cs201, cs202, cs301])
      if (c !== cs301 || i < 8)
        await M.Enrollment.create({
          student: students[i]._id,
          course: c._id,
          semester: sem._id,
          credits: c.credits,
        });
  const mid: any = await M.Exam.create({
    title: "CS201 Midterm",
    course: cs201._id,
    semester: sem._id,
    type: "midterm",
    date: day(10),
    start: "10:00",
    end: "12:00",
    venue: "Hall A",
    totalMarks: 50,
    weight: 30,
  });
  await submitMarks(
    String(mid._id),
    students.map((s, i) => ({ student: String(s._id), marks: 44 - i * 2 })),
    String(adminU._id),
  );
  await publishResults(String(mid._id));
  await M.Exam.create({
    title: "CS202 Final",
    course: cs202._id,
    semester: sem._id,
    type: "final",
    date: day(55),
    venue: "Hall B",
    totalMarks: 100,
    weight: 50,
  });
  for (let d = 1; d <= 10; d++)
    for (let i = 0; i < students.length; i++) {
      const dt = new Date(day(-d * 3));
      dt.setUTCHours(0, 0, 0, 0);
      await M.Attendance.create({
        course: cs201._id,
        semester: sem._id,
        student: students[i]._id,
        date: dt,
        status:
          (i === 3 && d % 2) || (i === 7 && d % 3 === 0)
            ? "absent"
            : d % 7 === 0 && i === 1
              ? "late"
              : "present",
      });
    }
  await M.Assignment.create({
    course: cs201._id,
    semester: sem._id,
    teacher: teachers[1]._id,
    title: "Assignment 1: Linked Lists",
    description: "Implement a singly linked list with insert/delete/search.",
    dueDate: day(7),
    maxMarks: 20,
  });
  await M.Assignment.create({
    course: cs201._id,
    semester: sem._id,
    teacher: teachers[1]._id,
    title: "Lecture notes — Week 1",
    kind: "material",
    description: "Overview and reading list.",
  });

  // finance
  const fsCS: any = await M.FeeStructure.create({
    name: "BSCS Semester Fee (placeholder amounts)",
    program: pCS._id,
    items: [
      { title: "Tuition", amount: 1800 },
      { title: "Lab fee", amount: 200 },
      { title: "Library & Sports", amount: 100 },
    ],
  });
  const sch: any = await M.Scholarship.create({
    name: "Merit Scholarship",
    kind: "merit",
    percentOff: 25,
    minCgpa: 3.5,
  });
  const sch2: any = await M.Scholarship.create({
    name: "Need-Based Aid",
    kind: "need",
    percentOff: 50,
    maxIncome: 30000,
  });
  await M.Scholarship.updateOne(
    { _id: sch._id },
    {
      $push: {
        awards: {
          student: students[0]._id,
          semester: sem._id,
          status: "awarded",
        },
      },
    },
  );
  for (let i = 0; i < students.length; i++) {
    const inv: any = await fees.generateInvoice(
      String(students[i]._id),
      String(sem._id),
      String(fsCS._id),
    );
    if (i % 3 === 0)
      await fees.recordPayment({
        invoice: String(inv._id),
        amount: inv.total,
        method: "bank",
        reference: "DEMO",
      });
    else if (i % 3 === 1)
      await fees.recordPayment({
        invoice: String(inv._id),
        amount: Math.round(inv.total / 2),
        method: "cash",
      });
    if (i === 5) {
      await M.Invoice.updateOne({ _id: inv._id }, { dueDate: day(-15) });
    }
  }
  await fees.refreshOverdue();

  // library
  const books = [
    [
      "9780262033848",
      "Introduction to Algorithms",
      "Cormen et al.",
      "Computer Science",
      4,
    ],
    ["9780134685991", "Effective Java", "Joshua Bloch", "Computer Science", 2],
    ["9780132350884", "Clean Code", "Robert C. Martin", "Computer Science", 3],
    [
      "9780073523323",
      "Operating System Concepts",
      "Silberschatz",
      "Computer Science",
      1,
    ],
    ["9780198520115", "Principles of Management", "Demo Author", "Business", 2],
  ];
  const bk: any[] = [];
  for (const [isbn, title, author, category, copies] of books)
    bk.push(
      await M.Book.create({
        isbn,
        title,
        author,
        category,
        copies,
        available: copies,
        location: "Shelf A",
      }),
    );
  const lib = await import("./services/library.service");
  const l1: any = await lib.issue(String(bk[0]._id), String(students[0].user));
  await lib.issue(String(bk[1]._id), String(students[1].user));
  await M.BookLoan.updateOne(
    { _id: (await lib.issue(String(bk[3]._id), String(students[2].user)))._id },
    { dueDate: day(-6) },
  );
  // hostel & transport
  for (const [h, n, g] of [
    ["Iqbal Hall", "101", "male"],
    ["Iqbal Hall", "102", "male"],
    ["Fatima Hall", "201", "female"],
    ["Fatima Hall", "202", "female"],
  ] as const)
    await M.HostelRoom.create({
      hostel: h,
      roomNo: n,
      floor: +n[0],
      capacity: 2,
      gender: g,
      rent: 150,
    });
  await M.HostelApplication.create({
    student: students[3]._id,
    preferredHostel: "Fatima Hall",
    reason: "Live far from campus",
  });
  const veh: any = await M.Vehicle.create({
    plate: "DEMO-101",
    model: "Coaster",
    capacity: 30,
    driver: "Demo Driver",
  });
  const route: any = await M.TransportRoute.create({
    name: "City Centre – Campus",
    code: "R1",
    vehicle: veh._id,
    fee: 40,
    stops: [
      { name: "City Centre", time: "07:00" },
      { name: "Park Road", time: "07:20" },
      { name: "Campus Gate", time: "07:50" },
    ],
  });
  await M.TransportRegistration.create({
    student: students[0]._id,
    route: route._id,
    stop: "Park Road",
    semester: sem._id,
  });
  // admissions
  const aps: [string, any, number, string][] = [
    ["Zainab Malik", pCS, 88, "submitted"],
    ["Omar Farooq", pCS, 72, "under_review"],
    ["Sara Ali", pEE, 91, "documents_verified"],
    ["Tariq Aziz", pEE, 55, "draft"],
  ];
  for (let i = 0; i < aps.length; i++) {
    const [n, p, pct, st] = aps[i];
    const u: any = await mk(n, `applicant${i + 1}`, "student");
    const doc: any = await M.Document.create({
      name: "Transcript (demo)",
      owner: u._id,
      mime: "application/pdf",
      path: "demo-missing.pdf",
    });
    await M.Application.create({
      applicant: u._id,
      appNo: `APP-DEMO-${i + 1}`,
      program: p._id,
      personal: { fullName: n, phone: "+000000000", gender: "female" },
      academic: { percentage: pct, previousInstitution: "Demo College" },
      documents: [
        {
          name: "Transcript",
          doc: doc._id,
          verified: st === "documents_verified",
        },
      ],
      status: st,
      history: [{ status: st }],
    });
  }
  // HR, complaints, approvals, announcements
  await M.Employee.create({
    name: "Demo Registrar Clerk",
    employeeId: "E-100",
    position: "Clerk",
    category: "administrative",
    baseSalary: 1500,
    allowances: 100,
    deductions: 50,
  });
  await M.JobPosting.create({
    title: "Lecturer — Computer Science (demo posting)",
    department: dCS._id,
    openings: 2,
  });
  await M.LeaveRequest.create({
    applicant: tUsers[1]._id,
    applicantRole: "teacher",
    department: dCS._id,
    type: "casual",
    startDate: day(5),
    endDate: day(6),
    days: 2,
    reason: "Family event (demo)",
  });
  await M.ApprovalRequest.create({
    title: "Purchase 20 lab workstations (demo)",
    description: "Upgrade of Lab 1",
    kind: "budget",
    requestedBy: tUsers[0]._id,
    department: dCS._id,
    amount: 24000,
  });
  await M.Complaint.create({
    user: students[0].user,
    student: students[0]._id,
    subject: "Wi-Fi in library is unstable (demo)",
    description: "Connection drops every few minutes.",
    category: "facilities",
  });
  await M.Announcement.create({
    title: "Welcome to Fall 2025 (demo announcement)",
    body: "Registration is open until the end of week 2. Check the academic calendar for key dates.",
    audience: ["all"],
    pinned: true,
  });
  await M.Setting.create({ key: "policy", value: {} });
  console.log(
    `Demo data created. All demo accounts use password: ${DEMO_PASSWORD}`,
  );
}
if (require.main === module) {
  (async () => {
    assertSecrets();
    await mongoose.connect(env.mongoUri);
    await seedDemo({ reset: process.argv.includes("--reset") });
    await mongoose.disconnect();
  })().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
