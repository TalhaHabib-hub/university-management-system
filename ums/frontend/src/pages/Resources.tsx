import React from "react";
import { ResourcePage, FieldDef } from "../components/ResourcePage";
import { post } from "../lib/api";
import { useToast } from "../components/ui";
import { ROLE_LABEL, DAYS } from "../lib/util";

const opt = (arr: string[]) =>
  arr.map((v) => ({
    value: v,
    label: v.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
  }));
const tn = (o: any) =>
  `${o.user?.name || "?"} (${o.employeeId || o.regNo || ""})`;
export const Campuses = () => (
  <ResourcePage
    resource="campuses"
    title="Campuses"
    singular="Campus"
    columns={[
      { key: "name", label: "Name" },
      { key: "code", label: "Code" },
      { key: "city", label: "City" },
      { key: "active", label: "Active", type: "bool" },
    ]}
    fields={[
      { name: "name", label: "Name", required: true },
      { name: "code", label: "Code", required: true },
      { name: "city", label: "City" },
      { name: "address", label: "Address" },
      { name: "active", label: "Active", type: "checkbox" },
    ]}
  />
);
export const Faculties = () => (
  <ResourcePage
    resource="faculties"
    title="Faculties"
    singular="Faculty"
    columns={[
      { key: "name", label: "Name" },
      { key: "code", label: "Code" },
      { key: "campus.name", label: "Campus" },
    ]}
    fields={[
      { name: "name", label: "Name", required: true },
      { name: "code", label: "Code", required: true },
      { name: "campus", label: "Campus", type: "ref", ref: "campuses" },
      {
        name: "dean",
        label: "Dean",
        type: "ref",
        ref: "teachers",
        refLabel: tn,
      },
    ]}
  />
);
export const Departments = () => (
  <ResourcePage
    resource="departments"
    title="Departments"
    singular="Department"
    columns={[
      { key: "name", label: "Name" },
      { key: "code", label: "Code" },
      { key: "faculty.name", label: "Faculty" },
      { key: "head.user.name", label: "Head" },
    ]}
    fields={[
      { name: "name", label: "Name", required: true },
      { name: "code", label: "Code", required: true },
      {
        name: "faculty",
        label: "Faculty",
        type: "ref",
        ref: "faculties",
        required: true,
      },
      {
        name: "head",
        label: "Head of department",
        type: "ref",
        ref: "teachers",
        refLabel: tn,
      },
      { name: "email", label: "Email", type: "email" },
    ]}
  />
);
export const Programs = () => (
  <ResourcePage
    resource="programs"
    title="Academic Programs"
    singular="Program"
    filters={[
      {
        name: "level",
        label: "Level",
        options: opt(["undergraduate", "postgraduate", "doctoral", "diploma"]),
      },
    ]}
    columns={[
      { key: "name", label: "Program" },
      { key: "code", label: "Code" },
      { key: "department.name", label: "Department" },
      { key: "level", label: "Level", type: "badge" },
      { key: "seats", label: "Seats" },
      { key: "minPercentage", label: "Min %" },
    ]}
    fields={[
      { name: "name", label: "Name", required: true },
      { name: "code", label: "Code", required: true },
      {
        name: "department",
        label: "Department",
        type: "ref",
        ref: "departments",
        required: true,
      },
      {
        name: "level",
        label: "Level",
        type: "select",
        options: opt(["undergraduate", "postgraduate", "doctoral", "diploma"]),
      },
      {
        name: "durationSemesters",
        label: "Duration (semesters)",
        type: "number",
      },
      { name: "totalCredits", label: "Total credits", type: "number" },
      { name: "seats", label: "Seats", type: "number" },
      {
        name: "minPercentage",
        label: "Minimum admission %",
        type: "number",
        min: 0,
        max: 100,
        hint: "Leave empty to use the university-wide policy.",
      },
      { name: "active", label: "Accepting applications", type: "checkbox" },
    ]}
  />
);
export const AcademicYears = () => (
  <ResourcePage
    resource="academic-years"
    title="Academic Years"
    singular="Academic Year"
    columns={[
      { key: "name", label: "Name" },
      { key: "startDate", label: "Start", type: "date" },
      { key: "endDate", label: "End", type: "date" },
      { key: "current", label: "Current", type: "bool" },
    ]}
    fields={[
      { name: "name", label: "Name (e.g. 2025-2026)", required: true },
      { name: "startDate", label: "Start", type: "date", required: true },
      { name: "endDate", label: "End", type: "date", required: true },
      { name: "current", label: "Current year", type: "checkbox" },
    ]}
  />
);
export const Semesters = () => (
  <ResourcePage
    resource="semesters"
    title="Semesters & Academic Calendar"
    singular="Semester"
    columns={[
      { key: "name", label: "Semester" },
      { key: "academicYear.name", label: "Year" },
      { key: "term", label: "Term", type: "badge" },
      { key: "startDate", label: "Start", type: "date" },
      { key: "endDate", label: "End", type: "date" },
      { key: "registrationOpen", label: "Registration", type: "bool" },
      { key: "current", label: "Current", type: "bool" },
      { key: "events", label: "Events" },
    ]}
    fields={[
      { name: "name", label: "Name", required: true },
      {
        name: "academicYear",
        label: "Academic year",
        type: "ref",
        ref: "academic-years",
        required: true,
      },
      {
        name: "term",
        label: "Term",
        type: "select",
        options: opt(["fall", "spring", "summer"]),
      },
      { name: "startDate", label: "Start", type: "date", required: true },
      { name: "endDate", label: "End", type: "date", required: true },
      {
        name: "registrationOpen",
        label: "Course registration open",
        type: "checkbox",
      },
      { name: "current", label: "Current semester", type: "checkbox" },
      {
        name: "eventsText",
        label: "Calendar events (one per line: YYYY-MM-DD | title)",
        type: "textarea",
      },
    ]}
    transformIn={(r) => ({
      ...r,
      eventsText: (r.events || [])
        .map((e: any) => `${String(e.date).slice(0, 10)} | ${e.title}`)
        .join("\n"),
    })}
    transformOut={(v) => {
      const { eventsText, ...rest } = v;
      const events = String(eventsText || "")
        .split("\n")
        .map((l: string) => l.trim())
        .filter(Boolean)
        .map((l: string) => {
          const [d, ...t] = l.split("|");
          return { date: d.trim(), title: t.join("|").trim() || "Event" };
        });
      return { ...rest, events };
    }}
  />
);
export const Courses = () => (
  <ResourcePage
    resource="courses"
    title="Courses"
    singular="Course"
    searchPlaceholder="Search code or title…"
    columns={[
      { key: "code", label: "Code" },
      { key: "title", label: "Title" },
      { key: "department.name", label: "Department" },
      { key: "credits", label: "Credits" },
      { key: "capacity", label: "Capacity" },
      {
        key: "prerequisites",
        label: "Prerequisites",
        render: (r) =>
          (r.prerequisites || []).map((p: any) => p.code).join(", ") || "—",
      },
      {
        key: "instructors",
        label: "Instructors",
        render: (r) =>
          (r.instructors || [])
            .map((t: any) => t.user?.name)
            .filter(Boolean)
            .join(", ") || "—",
      },
    ]}
    fields={[
      { name: "code", label: "Code", required: true },
      { name: "title", label: "Title", required: true },
      {
        name: "department",
        label: "Department",
        type: "ref",
        ref: "departments",
        required: true,
      },
      {
        name: "credits",
        label: "Credit hours",
        type: "number",
        required: true,
        min: 0,
        max: 12,
      },
      { name: "capacity", label: "Seat capacity", type: "number", min: 1 },
      {
        name: "semester",
        label: "Offered in semester",
        type: "ref",
        ref: "semesters",
      },
      {
        name: "prerequisites",
        label: "Prerequisites (hold Ctrl/Cmd to select several)",
        type: "multiref",
        ref: "courses",
        refLabel: (o: any) => `${o.code} — ${o.title}`,
      },
      {
        name: "instructors",
        label: "Instructors",
        type: "multiref",
        ref: "teachers",
        refLabel: tn,
      },
      { name: "description", label: "Description", type: "textarea" },
      { name: "active", label: "Active", type: "checkbox" },
    ]}
  />
);
export const Users = () => (
  <ResourcePage
    resource="users"
    title="Users & Roles"
    singular="User"
    filters={[
      {
        name: "role",
        label: "Role",
        options: Object.entries(ROLE_LABEL).map(([value, label]) => ({
          value,
          label,
        })),
      },
      {
        name: "active",
        label: "Status",
        options: [
          { value: "true", label: "Active" },
          { value: "false", label: "Deactivated" },
        ],
      },
    ]}
    columns={[
      { key: "name", label: "Name" },
      { key: "email", label: "Email" },
      {
        key: "role",
        label: "Role",
        render: (r) => ROLE_LABEL[r.role] || r.role,
      },
      { key: "active", label: "Active", type: "bool" },
      { key: "lastLogin", label: "Last login", type: "date" },
      { key: "demo", label: "Demo", type: "bool" },
    ]}
    fields={[
      { name: "name", label: "Full name", required: true },
      { name: "email", label: "Email", type: "email", required: true },
      {
        name: "role",
        label: "Role",
        type: "select",
        required: true,
        options: Object.entries(ROLE_LABEL).map(([value, label]) => ({
          value,
          label,
        })),
      },
      { name: "phone", label: "Phone" },
      {
        name: "password",
        label: "Password",
        type: "password",
        hint: "Required for new users; leave empty when editing to keep the current password.",
        required: false,
      },
      { name: "active", label: "Account active", type: "checkbox" },
    ]}
    transformOut={(v, ed) => {
      const o = { ...v };
      if (!o.password) delete o.password;
      if (ed === null && o.active === undefined) o.active = true;
      return o;
    }}
  />
);
export const Students = () => (
  <ResourcePage
    resource="students"
    title="Students"
    singular="Student"
    searchPlaceholder="Search reg. number…"
    createPath="/students"
    filters={[
      {
        name: "status",
        label: "Status",
        options: opt([
          "active",
          "suspended",
          "graduated",
          "withdrawn",
          "deferred",
        ]),
      },
    ]}
    columns={[
      { key: "regNo", label: "Reg. No" },
      { key: "user.name", label: "Name" },
      { key: "user.email", label: "Email" },
      { key: "program.name", label: "Program" },
      { key: "currentSemester", label: "Sem." },
      { key: "cgpa", label: "CGPA" },
      { key: "status", label: "Status", type: "badge" },
    ]}
    fields={[
      { name: "name", label: "Full name", required: true, createOnly: true },
      {
        name: "email",
        label: "Email",
        type: "email",
        required: true,
        createOnly: true,
      },
      {
        name: "program",
        label: "Program",
        type: "ref",
        ref: "programs",
        required: true,
        createOnly: true,
      },
      {
        name: "currentSemester",
        label: "Current semester no.",
        type: "number",
        min: 1,
      },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: opt([
          "active",
          "suspended",
          "graduated",
          "withdrawn",
          "deferred",
        ]),
      },
      {
        name: "gender",
        label: "Gender",
        type: "select",
        options: opt(["male", "female", "other"]),
      },
      { name: "dob", label: "Date of birth", type: "date" },
      { name: "guardianName", label: "Guardian name" },
      { name: "guardianPhone", label: "Guardian phone" },
      {
        name: "familyIncome",
        label: "Family income (scholarship eligibility)",
        type: "number",
        min: 0,
      },
      { name: "address", label: "Address" },
    ]}
    extraHeader={
      <p className="mb-4 rounded-xl bg-gold/15 p-3 text-sm">
        New students created here receive a one-time temporary password after
        saving (shown in the confirmation). Applicants normally become students
        through the Admissions workflow.
      </p>
    }
  />
);
export const Teachers = () => (
  <ResourcePage
    resource="teachers"
    title="Faculty"
    singular="Teacher"
    createPath="/teachers"
    filters={[
      {
        name: "status",
        label: "Status",
        options: opt(["active", "on_leave", "retired", "resigned"]),
      },
    ]}
    columns={[
      { key: "employeeId", label: "Employee ID" },
      { key: "user.name", label: "Name" },
      { key: "department.name", label: "Department" },
      { key: "designation", label: "Designation" },
      { key: "leaveBalance", label: "Leave days" },
      { key: "status", label: "Status", type: "badge" },
    ]}
    fields={[
      { name: "name", label: "Full name", required: true, createOnly: true },
      {
        name: "email",
        label: "Email",
        type: "email",
        required: true,
        createOnly: true,
      },
      {
        name: "employeeId",
        label: "Employee ID",
        required: true,
        createOnly: true,
      },
      {
        name: "department",
        label: "Department",
        type: "ref",
        ref: "departments",
        required: true,
        createOnly: true,
      },
      { name: "designation", label: "Designation" },
      { name: "qualification", label: "Qualification" },
      { name: "officeHours", label: "Office hours" },
      { name: "salary", label: "Monthly salary", type: "number", min: 0 },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: opt(["active", "on_leave", "retired", "resigned"]),
      },
    ]}
  />
);
export const Parents = () => (
  <ResourcePage
    resource="parents"
    title="Parents & Guardians"
    singular="Parent"
    createPath="/parents"
    canEdit={false}
    canDelete={false}
    columns={[
      { key: "user.name", label: "Name" },
      { key: "user.email", label: "Email" },
      { key: "relation", label: "Relation" },
      {
        key: "children",
        label: "Children",
        render: (r) =>
          (r.children || [])
            .map((c: any) => c.user?.name || c.regNo)
            .join(", ") || "—",
      },
    ]}
    fields={[
      { name: "name", label: "Full name", required: true },
      { name: "email", label: "Email", type: "email", required: true },
      { name: "relation", label: "Relation" },
      { name: "phone", label: "Phone" },
      {
        name: "children",
        label: "Linked students",
        type: "multiref",
        ref: "students",
      },
    ]}
  />
);
export const Exams = () => (
  <ResourcePage
    resource="exams"
    title="Examinations"
    singular="Exam"
    filters={[
      {
        name: "type",
        label: "Type",
        options: opt(["quiz", "midterm", "final", "practical", "assignment"]),
      },
    ]}
    columns={[
      { key: "title", label: "Exam" },
      { key: "course.code", label: "Course" },
      { key: "type", label: "Type", type: "badge" },
      { key: "date", label: "Date", type: "date" },
      { key: "venue", label: "Venue" },
      { key: "totalMarks", label: "Total" },
      { key: "weight", label: "Weight %" },
      { key: "published", label: "Published", type: "bool" },
    ]}
    fields={[
      { name: "title", label: "Title", required: true },
      {
        name: "course",
        label: "Course",
        type: "ref",
        ref: "courses",
        required: true,
      },
      {
        name: "semester",
        label: "Semester",
        type: "ref",
        ref: "semesters",
        required: true,
      },
      {
        name: "type",
        label: "Type",
        type: "select",
        options: opt(["quiz", "midterm", "final", "practical", "assignment"]),
      },
      { name: "date", label: "Date", type: "date" },
      { name: "start", label: "Start time", type: "time" },
      { name: "end", label: "End time", type: "time" },
      { name: "venue", label: "Venue" },
      { name: "totalMarks", label: "Total marks", type: "number", min: 1 },
      {
        name: "weight",
        label: "Weight in course grade (%)",
        type: "number",
        min: 0,
        max: 100,
      },
    ]}
  />
);
export const FeeStructures = () => (
  <ResourcePage
    resource="fee-structures"
    title="Fee Structures"
    singular="Fee Structure"
    columns={[
      { key: "name", label: "Name" },
      { key: "program.name", label: "Program" },
      { key: "semesterNo", label: "Semester no." },
      {
        key: "items",
        label: "Items",
        render: (r) =>
          (r.items || [])
            .map((i: any) => `${i.title}: ${i.amount}`)
            .join(" · "),
      },
      {
        key: "total",
        label: "Total",
        render: (r) =>
          (r.items || [])
            .reduce((s: number, i: any) => s + i.amount, 0)
            .toLocaleString(),
      },
      { key: "active", label: "Active", type: "bool" },
    ]}
    fields={[
      { name: "name", label: "Name", required: true },
      {
        name: "program",
        label: "Program (empty = all)",
        type: "ref",
        ref: "programs",
      },
      {
        name: "semesterNo",
        label: "Semester number (empty = any)",
        type: "number",
        min: 1,
      },
      {
        name: "itemsText",
        label: "Fee items (one per line: Title | Amount)",
        type: "textarea",
        required: true,
      },
      { name: "active", label: "Active", type: "checkbox" },
    ]}
    transformIn={(r) => ({
      ...r,
      itemsText: (r.items || [])
        .map((i: any) => `${i.title} | ${i.amount}`)
        .join("\n"),
    })}
    transformOut={(v) => {
      const { itemsText, ...rest } = v;
      return {
        ...rest,
        items: String(itemsText || "")
          .split("\n")
          .map((l: string) => l.trim())
          .filter(Boolean)
          .map((l: string) => {
            const [t, a] = l.split("|");
            return { title: t.trim(), amount: Number(a) };
          }),
      };
    }}
  />
);
export const Employees = () => (
  <ResourcePage
    resource="employees"
    title="Staff Records"
    singular="Employee"
    filters={[
      {
        name: "category",
        label: "Category",
        options: opt(["academic", "administrative", "support", "technical"]),
      },
      {
        name: "status",
        label: "Status",
        options: opt(["active", "on_leave", "terminated", "retired"]),
      },
    ]}
    columns={[
      { key: "employeeId", label: "ID" },
      { key: "name", label: "Name" },
      { key: "position", label: "Position" },
      { key: "department.name", label: "Department" },
      { key: "category", label: "Category", type: "badge" },
      { key: "baseSalary", label: "Base salary", type: "money" },
      { key: "leaveBalance", label: "Leave" },
      { key: "status", label: "Status", type: "badge" },
    ]}
    fields={[
      { name: "name", label: "Full name", required: true },
      { name: "employeeId", label: "Employee ID", required: true },
      { name: "position", label: "Position", required: true },
      {
        name: "department",
        label: "Department",
        type: "ref",
        ref: "departments",
      },
      {
        name: "category",
        label: "Category",
        type: "select",
        options: opt(["academic", "administrative", "support", "technical"]),
      },
      { name: "email", label: "Email", type: "email" },
      { name: "phone", label: "Phone" },
      { name: "joinDate", label: "Join date", type: "date" },
      { name: "baseSalary", label: "Base salary", type: "number", min: 0 },
      { name: "allowances", label: "Allowances", type: "number", min: 0 },
      { name: "deductions", label: "Deductions", type: "number", min: 0 },
      {
        name: "leaveBalance",
        label: "Leave balance (days)",
        type: "number",
        min: 0,
      },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: opt(["active", "on_leave", "terminated", "retired"]),
      },
    ]}
  />
);
export const EmployeeAttendance = () => (
  <ResourcePage
    resource="employee-attendance"
    title="Staff Attendance"
    singular="Record"
    filters={[
      {
        name: "status",
        label: "Status",
        options: opt(["present", "absent", "late", "leave"]),
      },
    ]}
    columns={[
      { key: "employee.name", label: "Employee" },
      { key: "date", label: "Date", type: "date" },
      { key: "status", label: "Status", type: "badge" },
      { key: "checkIn", label: "In" },
      { key: "checkOut", label: "Out" },
    ]}
    fields={[
      {
        name: "employee",
        label: "Employee",
        type: "ref",
        ref: "employees",
        required: true,
        createOnly: true,
        refLabel: (o: any) => `${o.name} (${o.employeeId})`,
      },
      {
        name: "date",
        label: "Date",
        type: "date",
        required: true,
        createOnly: true,
      },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: opt(["present", "absent", "late", "leave"]),
        required: true,
      },
      { name: "checkIn", label: "Check-in", type: "time" },
      { name: "checkOut", label: "Check-out", type: "time" },
    ]}
  />
);
export const Books = () => (
  <ResourcePage
    resource="books"
    title="Book Catalog"
    singular="Book"
    searchPlaceholder="Title, author, ISBN…"
    columns={[
      { key: "title", label: "Title" },
      { key: "author", label: "Author" },
      { key: "isbn", label: "ISBN" },
      { key: "category", label: "Category" },
      { key: "copies", label: "Copies" },
      { key: "available", label: "Available" },
      { key: "location", label: "Location" },
    ]}
    fields={[
      { name: "title", label: "Title", required: true },
      { name: "author", label: "Author", required: true },
      { name: "isbn", label: "ISBN" },
      { name: "category", label: "Category" },
      { name: "publisher", label: "Publisher" },
      { name: "year", label: "Year", type: "number" },
      {
        name: "copies",
        label: "Copies",
        type: "number",
        min: 0,
        required: true,
      },
      { name: "location", label: "Shelf location" },
    ]}
  />
);
export const HostelRooms = () => (
  <ResourcePage
    resource="hostel-rooms"
    title="Hostel Rooms"
    singular="Room"
    filters={[
      {
        name: "status",
        label: "Status",
        options: opt(["available", "full", "maintenance"]),
      },
      {
        name: "gender",
        label: "Gender",
        options: opt(["male", "female", "any"]),
      },
    ]}
    columns={[
      { key: "hostel", label: "Hostel" },
      { key: "roomNo", label: "Room" },
      { key: "floor", label: "Floor" },
      { key: "gender", label: "Gender", type: "badge" },
      { key: "capacity", label: "Beds" },
      { key: "occupied", label: "Occupied" },
      { key: "rent", label: "Rent", type: "money" },
      { key: "status", label: "Status", type: "badge" },
    ]}
    fields={[
      { name: "hostel", label: "Hostel", required: true },
      { name: "roomNo", label: "Room number", required: true },
      { name: "floor", label: "Floor", type: "number" },
      {
        name: "capacity",
        label: "Beds",
        type: "number",
        min: 1,
        required: true,
      },
      {
        name: "gender",
        label: "Gender",
        type: "select",
        options: opt(["any", "male", "female"]),
      },
      { name: "rent", label: "Rent", type: "number", min: 0 },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: opt(["available", "full", "maintenance"]),
      },
    ]}
  />
);
export const Vehicles = () => (
  <ResourcePage
    resource="vehicles"
    title="Vehicles"
    singular="Vehicle"
    columns={[
      { key: "plate", label: "Plate" },
      { key: "model", label: "Model" },
      { key: "capacity", label: "Seats" },
      { key: "driver", label: "Driver" },
      { key: "driverPhone", label: "Driver phone" },
      { key: "status", label: "Status", type: "badge" },
    ]}
    fields={[
      { name: "plate", label: "Plate", required: true },
      { name: "model", label: "Model" },
      { name: "capacity", label: "Seats", type: "number", min: 1 },
      { name: "driver", label: "Driver" },
      { name: "driverPhone", label: "Driver phone" },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: opt(["active", "maintenance", "retired"]),
      },
    ]}
  />
);
export const TransportRoutes = () => (
  <ResourcePage
    resource="transport-routes"
    title="Transport Routes"
    singular="Route"
    columns={[
      { key: "code", label: "Code" },
      { key: "name", label: "Route" },
      { key: "vehicle.plate", label: "Vehicle" },
      { key: "fee", label: "Fee", type: "money" },
      {
        key: "stops",
        label: "Stops",
        render: (r) =>
          (r.stops || [])
            .map((s: any) => `${s.name} ${s.time || ""}`)
            .join(" → "),
      },
      { key: "active", label: "Active", type: "bool" },
    ]}
    fields={[
      { name: "code", label: "Code", required: true },
      { name: "name", label: "Name", required: true },
      {
        name: "vehicle",
        label: "Vehicle",
        type: "ref",
        ref: "vehicles",
        refLabel: (o: any) => `${o.plate} (${o.capacity} seats)`,
      },
      { name: "fee", label: "Fee", type: "number", min: 0 },
      {
        name: "stopsText",
        label: "Stops (one per line: Name | HH:MM)",
        type: "textarea",
      },
      { name: "active", label: "Active", type: "checkbox" },
    ]}
    transformIn={(r) => ({
      ...r,
      stopsText: (r.stops || [])
        .map((s: any) => `${s.name} | ${s.time || ""}`)
        .join("\n"),
    })}
    transformOut={(v) => {
      const { stopsText, ...rest } = v;
      return {
        ...rest,
        stops: String(stopsText || "")
          .split("\n")
          .map((l: string) => l.trim())
          .filter(Boolean)
          .map((l: string) => {
            const [n, t] = l.split("|");
            return { name: n.trim(), time: (t || "").trim() };
          }),
      };
    }}
  />
);
export const TransportRegistrations = () => (
  <ResourcePage
    resource="transport-registrations"
    title="Transport Registrations"
    singular="Registration"
    canEdit={false}
    columns={[
      { key: "student.regNo", label: "Reg. No" },
      { key: "student.user.name", label: "Student" },
      { key: "route.name", label: "Route" },
      { key: "stop", label: "Stop" },
      { key: "status", label: "Status", type: "badge" },
    ]}
    fields={[
      {
        name: "student",
        label: "Student",
        type: "ref",
        ref: "students",
        required: true,
      },
      {
        name: "route",
        label: "Route",
        type: "ref",
        ref: "transport-routes",
        required: true,
      },
      { name: "stop", label: "Stop" },
    ]}
  />
);
export const Announcements = () => (
  <ResourcePage
    resource="announcements"
    title="Announcements"
    singular="Announcement"
    columns={[
      { key: "title", label: "Title" },
      {
        key: "body",
        label: "Message",
        render: (r) => <span className="line-clamp-2 max-w-md">{r.body}</span>,
      },
      {
        key: "audience",
        label: "Audience",
        render: (r) =>
          r.audience?.length
            ? r.audience.map((a: string) => ROLE_LABEL[a] || a).join(", ")
            : "Everyone",
      },
      { key: "author.name", label: "By" },
      { key: "createdAt", label: "Posted", type: "date" },
      { key: "pinned", label: "Pinned", type: "bool" },
    ]}
    fields={[
      { name: "title", label: "Title", required: true },
      { name: "body", label: "Message", type: "textarea", required: true },
      {
        name: "audienceText",
        label:
          'Audience roles, comma-separated (empty or "all" = everyone). e.g. student, teacher',
        hint: "Valid roles: " + Object.keys(ROLE_LABEL).join(", "),
      },
      { name: "pinned", label: "Pin to top", type: "checkbox" },
    ]}
    transformIn={(r) => ({ ...r, audienceText: (r.audience || []).join(", ") })}
    transformOut={(v) => {
      const { audienceText, ...rest } = v;
      return {
        ...rest,
        audience: String(audienceText || "")
          .split(",")
          .map((s: string) => s.trim())
          .filter(Boolean),
      };
    }}
  />
);
export const AuditLogs = () => (
  <ResourcePage
    resource="audit-logs"
    title="Audit Logs"
    subtitle="Every state-changing request and sign-in is recorded."
    defaultSort="-createdAt"
    searchPlaceholder="Search action or path…"
    filters={[
      {
        name: "method",
        label: "Method",
        options: ["POST", "PATCH", "DELETE"].map((v) => ({
          value: v,
          label: v,
        })),
      },
    ]}
    columns={[
      {
        key: "createdAt",
        label: "When",
        render: (r) => new Date(r.createdAt).toLocaleString(),
      },
      { key: "user.name", label: "User" },
      {
        key: "role",
        label: "Role",
        render: (r) => ROLE_LABEL[r.role] || r.role || "—",
      },
      { key: "action", label: "Action" },
      { key: "path", label: "Path" },
      { key: "status", label: "Status" },
      { key: "ip", label: "IP" },
    ]}
  />
);
