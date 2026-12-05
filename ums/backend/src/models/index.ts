import mongoose, { Schema, Types } from "mongoose";
export const ROLES = [
  "super_admin",
  "principal",
  "admission",
  "teacher",
  "student",
  "hod",
  "finance",
  "exam_controller",
  "librarian",
  "hr",
  "hostel_admin",
  "transport_admin",
  "parent",
] as const;
export type Role = (typeof ROLES)[number];
const R = (ref: string, extra: any = {}) => ({
  type: Schema.Types.ObjectId,
  ref,
  ...extra,
});
const opts = { timestamps: true } as const;
function M(name: string, def: any, idx: any[] = []) {
  const s = new Schema(def, opts);
  idx.forEach((i) => s.index(i[0], i[1] || {}));
  return (
    (mongoose.models[name] as mongoose.Model<any>) ||
    mongoose.model<any>(name, s)
  );
}
// ---------- Organisation ----------
export const Campus = M("Campus", {
  name: { type: String, required: true, unique: true },
  code: { type: String, required: true, unique: true },
  address: String,
  city: String,
  active: { type: Boolean, default: true },
});
export const Faculty = M("Faculty", {
  name: { type: String, required: true },
  code: { type: String, required: true, unique: true },
  campus: R("Campus"),
  dean: R("Teacher"),
});
export const Department = M(
  "Department",
  {
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    faculty: R("Faculty", { required: true }),
    head: R("Teacher"),
    email: String,
  },
  [[{ faculty: 1 }]],
);
export const Program = M(
  "Program",
  {
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    department: R("Department", { required: true }),
    level: {
      type: String,
      enum: ["undergraduate", "postgraduate", "doctoral", "diploma"],
      default: "undergraduate",
    },
    durationSemesters: { type: Number, default: 8 },
    totalCredits: { type: Number, default: 120 },
    seats: { type: Number, default: 50 },
    minPercentage: Number,
    active: { type: Boolean, default: true },
  },
  [[{ department: 1 }]],
);
export const AcademicYear = M("AcademicYear", {
  name: { type: String, required: true, unique: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  current: { type: Boolean, default: false },
});
export const Semester = M(
  "Semester",
  {
    name: { type: String, required: true },
    academicYear: R("AcademicYear", { required: true }),
    term: { type: String, enum: ["fall", "spring", "summer"], default: "fall" },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    registrationOpen: { type: Boolean, default: false },
    current: { type: Boolean, default: false },
    events: [
      { title: String, date: Date, kind: { type: String, default: "event" } },
    ],
  },
  [[{ academicYear: 1, term: 1 }, { unique: true }]],
);
export const Course = M(
  "Course",
  {
    code: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    department: R("Department", { required: true }),
    credits: { type: Number, required: true, min: 0, max: 12 },
    prerequisites: [R("Course")],
    capacity: { type: Number, default: 40 },
    semester: R("Semester"),
    instructors: [R("Teacher")],
    description: String,
    active: { type: Boolean, default: true },
  },
  [[{ department: 1 }]],
);
// ---------- People ----------
export const User = M("User", {
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: { type: String, required: true, select: false },
  name: { type: String, required: true },
  role: { type: String, enum: ROLES, required: true, index: true },
  phone: String,
  avatar: String,
  active: { type: Boolean, default: true },
  emailVerified: { type: Boolean, default: false },
  emailVerifyToken: { type: String, select: false },
  resetToken: { type: String, select: false },
  resetExpires: { type: Date, select: false },
  failedLogins: { type: Number, default: 0 },
  lockUntil: Date,
  lastLogin: Date,
  demo: { type: Boolean, default: false },
  theme: { type: String, default: "light" },
  profileRef: { type: Schema.Types.ObjectId },
});
export const RefreshToken = M(
  "RefreshToken",
  {
    user: R("User", { required: true, index: true }),
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revoked: { type: Boolean, default: false },
    replacedBy: String,
    userAgent: String,
    ip: String,
  },
  [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]],
);
export const Student = M(
  "Student",
  {
    user: R("User", { required: true, unique: true }),
    regNo: { type: String, required: true, unique: true },
    program: R("Program", { required: true }),
    department: R("Department"),
    campus: R("Campus"),
    batchYear: Number,
    currentSemester: { type: Number, default: 1 },
    status: {
      type: String,
      enum: ["active", "suspended", "graduated", "withdrawn", "deferred"],
      default: "active",
    },
    dob: Date,
    gender: String,
    address: String,
    guardianName: String,
    guardianPhone: String,
    familyIncome: Number,
    cgpa: { type: Number, default: 0 },
    creditsEarned: { type: Number, default: 0 },
    parents: [R("Parent")],
  },
  [[{ program: 1 }]],
);
export const Teacher = M("Teacher", {
  user: R("User", { required: true, unique: true }),
  employeeId: { type: String, required: true, unique: true },
  department: R("Department", { required: true }),
  designation: { type: String, default: "Lecturer" },
  qualification: String,
  officeHours: String,
  joinDate: Date,
  status: {
    type: String,
    enum: ["active", "on_leave", "retired", "resigned"],
    default: "active",
  },
  salary: Number,
  leaveBalance: { type: Number, default: 20 },
});
export const Parent = M("Parent", {
  user: R("User", { required: true, unique: true }),
  children: [R("Student")],
  relation: String,
  phone: String,
  address: String,
});
export const Employee = M("Employee", {
  user: R("User"),
  name: { type: String, required: true },
  employeeId: { type: String, required: true, unique: true },
  department: R("Department"),
  position: { type: String, required: true },
  category: {
    type: String,
    enum: ["academic", "administrative", "support", "technical"],
    default: "administrative",
  },
  email: String,
  phone: String,
  joinDate: Date,
  baseSalary: { type: Number, default: 0 },
  allowances: { type: Number, default: 0 },
  deductions: { type: Number, default: 0 },
  leaveBalance: { type: Number, default: 20 },
  status: {
    type: String,
    enum: ["active", "on_leave", "terminated", "retired"],
    default: "active",
  },
  performance: [
    { period: String, rating: Number, notes: String, reviewedBy: R("User") },
  ],
});
export const EmployeeAttendance = M(
  "EmployeeAttendance",
  {
    employee: R("Employee", { required: true }),
    date: { type: Date, required: true },
    status: {
      type: String,
      enum: ["present", "absent", "late", "leave"],
      default: "present",
    },
    checkIn: String,
    checkOut: String,
  },
  [[{ employee: 1, date: 1 }, { unique: true }]],
);
export const JobPosting = M("JobPosting", {
  title: { type: String, required: true },
  department: R("Department"),
  description: String,
  openings: { type: Number, default: 1 },
  status: { type: String, enum: ["open", "closed", "draft"], default: "open" },
  deadline: Date,
  candidates: [
    {
      name: String,
      email: String,
      phone: String,
      stage: {
        type: String,
        enum: [
          "applied",
          "shortlisted",
          "interview",
          "offered",
          "hired",
          "rejected",
        ],
        default: "applied",
      },
      notes: String,
    },
  ],
});
export const LeaveRequest = M("LeaveRequest", {
  applicant: R("User", { required: true, index: true }),
  applicantRole: String,
  department: R("Department"),
  type: {
    type: String,
    enum: ["annual", "sick", "casual", "unpaid", "maternity", "study"],
    default: "annual",
  },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  days: Number,
  reason: { type: String, required: true },
  status: {
    type: String,
    enum: ["pending", "approved", "rejected", "cancelled"],
    default: "pending",
    index: true,
  },
  decidedBy: R("User"),
  decisionNote: String,
  decidedAt: Date,
});
export const Payroll = M(
  "Payroll",
  {
    employee: R("Employee", { required: true }),
    teacher: R("Teacher"),
    month: { type: String, required: true },
    base: Number,
    allowances: Number,
    deductions: Number,
    unpaidLeaveDeduction: { type: Number, default: 0 },
    net: Number,
    status: {
      type: String,
      enum: ["draft", "approved", "paid"],
      default: "draft",
    },
    paidAt: Date,
  },
  [[{ employee: 1, month: 1 }, { unique: true }]],
);
// ---------- Admissions ----------
export const Application = M("Application", {
  applicant: R("User", { required: true, index: true }),
  appNo: { type: String, unique: true },
  program: R("Program", { required: true }),
  preference2: R("Program"),
  personal: {
    fullName: String,
    dob: Date,
    gender: String,
    phone: String,
    address: String,
    nationalId: String,
    familyIncome: Number,
  },
  academic: {
    previousInstitution: String,
    percentage: { type: Number, min: 0, max: 100 },
    passingYear: Number,
  },
  documents: [
    {
      name: String,
      doc: R("Document"),
      verified: { type: Boolean, default: false },
      verifiedBy: R("User"),
      note: String,
    },
  ],
  testScore: Number,
  interviewScore: Number,
  interview: { date: Date, venue: String, notes: String },
  testSlot: { date: Date, venue: String },
  meritScore: Number,
  meritRank: Number,
  status: {
    type: String,
    enum: [
      "draft",
      "submitted",
      "under_review",
      "documents_verified",
      "test_scheduled",
      "interview_scheduled",
      "shortlisted",
      "offered",
      "accepted",
      "enrolled",
      "rejected",
      "withdrawn",
    ],
    default: "draft",
    index: true,
  },
  history: [
    {
      status: String,
      by: R("User"),
      note: String,
      at: { type: Date, default: Date.now },
    },
  ],
  offerLetterNo: String,
  student: R("Student"),
});
// ---------- Academics ----------
export const Enrollment = M(
  "Enrollment",
  {
    student: R("Student", { required: true }),
    course: R("Course", { required: true }),
    semester: R("Semester", { required: true }),
    status: {
      type: String,
      enum: ["enrolled", "dropped", "completed", "failed", "withdrawn"],
      default: "enrolled",
    },
    grade: String,
    gradePoints: Number,
    marks: Number,
    credits: Number,
  },
  [
    [{ student: 1, course: 1, semester: 1 }, { unique: true }],
    [{ course: 1, semester: 1, status: 1 }],
  ],
);
export const TimetableEntry = M(
  "TimetableEntry",
  {
    semester: R("Semester", { required: true }),
    course: R("Course", { required: true }),
    teacher: R("Teacher", { required: true }),
    program: R("Program"),
    section: { type: String, default: "A" },
    day: { type: Number, min: 0, max: 6, required: true },
    start: { type: String, required: true },
    end: { type: String, required: true },
    room: { type: String, required: true },
    kind: {
      type: String,
      enum: ["lecture", "lab", "tutorial", "seminar"],
      default: "lecture",
    },
  },
  [[{ semester: 1, day: 1 }]],
);
export const Attendance = M(
  "Attendance",
  {
    course: R("Course", { required: true }),
    semester: R("Semester", { required: true }),
    student: R("Student", { required: true }),
    date: { type: Date, required: true },
    status: {
      type: String,
      enum: ["present", "absent", "late", "excused"],
      required: true,
    },
    markedBy: R("User"),
  },
  [
    [{ course: 1, student: 1, date: 1 }, { unique: true }],
    [{ student: 1, semester: 1 }],
  ],
);
export const Assignment = M(
  "Assignment",
  {
    course: R("Course", { required: true }),
    semester: R("Semester"),
    teacher: R("Teacher"),
    title: { type: String, required: true },
    description: String,
    kind: {
      type: String,
      enum: ["assignment", "quiz", "material"],
      default: "assignment",
    },
    dueDate: Date,
    maxMarks: { type: Number, default: 100 },
    files: [R("Document")],
    submissions: [
      {
        student: R("Student"),
        file: R("Document"),
        text: String,
        submittedAt: { type: Date, default: Date.now },
        marks: Number,
        feedback: String,
      },
    ],
  },
  [[{ course: 1 }]],
);
export const Exam = M(
  "Exam",
  {
    title: { type: String, required: true },
    course: R("Course", { required: true }),
    semester: R("Semester", { required: true }),
    type: {
      type: String,
      enum: ["quiz", "midterm", "final", "practical", "assignment"],
      default: "final",
    },
    date: Date,
    start: String,
    end: String,
    venue: String,
    totalMarks: { type: Number, default: 100 },
    weight: { type: Number, default: 100 },
    published: { type: Boolean, default: false },
    registrations: [R("Student")],
    seating: [{ student: R("Student"), room: String, seat: String }],
  },
  [[{ course: 1, semester: 1 }]],
);
export const Result = M(
  "Result",
  {
    exam: R("Exam", { required: true }),
    course: R("Course", { required: true }),
    semester: R("Semester", { required: true }),
    student: R("Student", { required: true }),
    marks: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["draft", "submitted", "published"],
      default: "draft",
    },
    submittedBy: R("User"),
  },
  [[{ exam: 1, student: 1 }, { unique: true }], [{ student: 1, semester: 1 }]],
);
export const Recheck = M("Recheck", {
  student: R("Student", { required: true }),
  result: R("Result", { required: true }),
  reason: { type: String, required: true },
  status: {
    type: String,
    enum: ["pending", "accepted", "rejected", "completed"],
    default: "pending",
  },
  newMarks: Number,
  decidedBy: R("User"),
  fee: Number,
});
// ---------- Finance ----------
export const FeeStructure = M("FeeStructure", {
  name: { type: String, required: true },
  program: R("Program"),
  semesterNo: Number,
  items: [
    {
      title: { type: String, required: true },
      amount: { type: Number, required: true, min: 0 },
    },
  ],
  active: { type: Boolean, default: true },
});
export const Scholarship = M("Scholarship", {
  name: { type: String, required: true },
  kind: {
    type: String,
    enum: ["merit", "need", "sports", "other"],
    default: "merit",
  },
  percentOff: { type: Number, min: 0, max: 100 },
  amountOff: Number,
  minCgpa: Number,
  maxIncome: Number,
  active: { type: Boolean, default: true },
  awards: [
    {
      student: R("Student"),
      semester: R("Semester"),
      status: {
        type: String,
        enum: ["applied", "awarded", "rejected", "revoked"],
        default: "applied",
      },
      note: String,
    },
  ],
});
export const Invoice = M("Invoice", {
  invoiceNo: { type: String, unique: true },
  student: R("Student", { required: true, index: true }),
  semester: R("Semester"),
  feeStructure: R("FeeStructure"),
  items: [{ title: String, amount: Number }],
  gross: Number,
  discount: { type: Number, default: 0 },
  scholarship: R("Scholarship"),
  lateFee: { type: Number, default: 0 },
  total: Number,
  paid: { type: Number, default: 0 },
  dueDate: Date,
  status: {
    type: String,
    enum: ["unpaid", "partial", "paid", "overdue", "cancelled", "refunded"],
    default: "unpaid",
    index: true,
  },
});
export const Payment = M("Payment", {
  invoice: R("Invoice", { required: true }),
  student: R("Student", { required: true }),
  amount: { type: Number, required: true, min: 0.01 },
  method: {
    type: String,
    enum: ["cash", "bank", "card", "online"],
    default: "cash",
  },
  reference: String,
  gatewayRef: String,
  receivedBy: R("User"),
  status: {
    type: String,
    enum: ["completed", "pending", "failed", "refunded"],
    default: "completed",
  },
});
export const Refund = M("Refund", {
  invoice: R("Invoice", { required: true }),
  student: R("Student", { required: true }),
  amount: { type: Number, required: true, min: 0.01 },
  reason: { type: String, required: true },
  status: {
    type: String,
    enum: ["pending", "approved", "rejected", "processed"],
    default: "pending",
  },
  decidedBy: R("User"),
  note: String,
});
// ---------- Library / Hostel / Transport ----------
export const Book = M("Book", {
  isbn: { type: String, unique: true, sparse: true },
  title: { type: String, required: true },
  author: { type: String, required: true },
  category: String,
  publisher: String,
  year: Number,
  copies: { type: Number, default: 1, min: 0 },
  available: { type: Number, default: 1, min: 0 },
  location: String,
  reservations: [
    {
      user: R("User"),
      at: { type: Date, default: Date.now },
      status: {
        type: String,
        enum: ["waiting", "ready", "fulfilled", "cancelled"],
        default: "waiting",
      },
    },
  ],
});
export const BookLoan = M("BookLoan", {
  book: R("Book", { required: true }),
  user: R("User", { required: true, index: true }),
  issuedAt: { type: Date, default: Date.now },
  dueDate: { type: Date, required: true },
  returnedAt: Date,
  fine: { type: Number, default: 0 },
  finePaid: { type: Boolean, default: false },
  renewals: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ["issued", "returned", "lost"],
    default: "issued",
    index: true,
  },
});
export const HostelRoom = M(
  "HostelRoom",
  {
    hostel: { type: String, required: true },
    roomNo: { type: String, required: true },
    floor: Number,
    capacity: { type: Number, required: true, min: 1 },
    occupied: { type: Number, default: 0 },
    gender: { type: String, enum: ["male", "female", "any"], default: "any" },
    rent: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["available", "full", "maintenance"],
      default: "available",
    },
  },
  [[{ hostel: 1, roomNo: 1 }, { unique: true }]],
);
export const HostelApplication = M("HostelApplication", {
  student: R("Student", { required: true }),
  preferredHostel: String,
  reason: String,
  status: {
    type: String,
    enum: ["pending", "allocated", "rejected", "vacated"],
    default: "pending",
    index: true,
  },
  room: R("HostelRoom"),
  allocatedAt: Date,
  vacatedAt: Date,
  decisionNote: String,
});
export const Vehicle = M("Vehicle", {
  plate: { type: String, required: true, unique: true },
  model: String,
  capacity: { type: Number, default: 40 },
  driver: String,
  driverPhone: String,
  status: {
    type: String,
    enum: ["active", "maintenance", "retired"],
    default: "active",
  },
});
export const TransportRoute = M("TransportRoute", {
  name: { type: String, required: true },
  code: { type: String, required: true, unique: true },
  stops: [{ name: String, time: String }],
  vehicle: R("Vehicle"),
  fee: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
});
export const TransportRegistration = M(
  "TransportRegistration",
  {
    student: R("Student", { required: true }),
    route: R("TransportRoute", { required: true }),
    stop: String,
    semester: R("Semester"),
    status: { type: String, enum: ["active", "cancelled"], default: "active" },
  },
  [[{ student: 1, route: 1 }, { unique: true }]],
);
// ---------- Communication / system ----------
export const Notification = M("Notification", {
  user: R("User", { required: true, index: true }),
  title: { type: String, required: true },
  body: String,
  kind: { type: String, default: "info" },
  link: String,
  read: { type: Boolean, default: false },
});
export const Message = M("Message", {
  from: R("User", { required: true }),
  to: R("User", { required: true, index: true }),
  subject: String,
  body: { type: String, required: true },
  read: { type: Boolean, default: false },
});
export const Announcement = M("Announcement", {
  title: { type: String, required: true },
  body: { type: String, required: true },
  audience: [{ type: String }],
  department: R("Department"),
  course: R("Course"),
  author: R("User"),
  pinned: { type: Boolean, default: false },
});
export const Document = M("Document", {
  name: { type: String, required: true },
  originalName: String,
  mime: String,
  size: Number,
  path: String,
  owner: R("User"),
  category: { type: String, default: "general" },
  visibility: {
    type: String,
    enum: ["private", "public", "staff"],
    default: "private",
  },
});
export const Complaint = M("Complaint", {
  student: R("Student"),
  user: R("User", { required: true }),
  subject: { type: String, required: true },
  description: { type: String, required: true },
  category: { type: String, default: "general" },
  status: {
    type: String,
    enum: ["open", "in_progress", "resolved", "closed"],
    default: "open",
    index: true,
  },
  priority: {
    type: String,
    enum: ["low", "medium", "high"],
    default: "medium",
  },
  responses: [
    { by: R("User"), text: String, at: { type: Date, default: Date.now } },
  ],
});
export const ApprovalRequest = M("ApprovalRequest", {
  title: { type: String, required: true },
  description: String,
  kind: { type: String, default: "general" },
  requestedBy: R("User", { required: true }),
  department: R("Department"),
  amount: Number,
  status: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "pending",
    index: true,
  },
  decidedBy: R("User"),
  decisionNote: String,
  decidedAt: Date,
});
export const AuditLog = M(
  "AuditLog",
  {
    user: R("User"),
    role: String,
    action: { type: String, required: true },
    resource: String,
    resourceId: String,
    method: String,
    path: String,
    status: Number,
    ip: String,
    meta: Schema.Types.Mixed,
  },
  [[{ createdAt: -1 }], [{ user: 1 }]],
);
export const Setting = M("Setting", {
  key: { type: String, required: true, unique: true },
  value: Schema.Types.Mixed,
});
export { Types };
