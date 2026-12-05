export const fmtDate = (d?: any) =>
  d
    ? new Date(d).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";
export const fmtDateTime = (d?: any) =>
  d
    ? new Date(d).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
export const fmtMoney = (n?: number) =>
  (n ?? 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
export const pick = (o: any, path: string) =>
  path.split(".").reduce((a, k) => (a == null ? undefined : a[k]), o);
export const cls = (...a: (string | false | null | undefined)[]) =>
  a.filter(Boolean).join(" ");
export const humanize = (s: string) =>
  s.replace(/[_-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin",
  principal: "Vice Chancellor",
  admission: "Admission Office",
  teacher: "Teacher",
  student: "Student",
  hod: "Head of Department",
  finance: "Finance",
  exam_controller: "Examination Controller",
  librarian: "Librarian",
  hr: "HR",
  hostel_admin: "Hostel Administrator",
  transport_admin: "Transport Administrator",
  parent: "Parent / Guardian",
};
export const statusTone = (
  s: string,
): "green" | "red" | "amber" | "blue" | "gray" => {
  const x = (s || "").toLowerCase();
  if (
    [
      "paid",
      "approved",
      "active",
      "completed",
      "enrolled",
      "allocated",
      "published",
      "present",
      "resolved",
      "awarded",
      "processed",
      "accepted",
      "returned",
      "open",
      "available",
      "hired",
    ].includes(x)
  )
    return "green";
  if (
    [
      "rejected",
      "overdue",
      "failed",
      "absent",
      "cancelled",
      "revoked",
      "withdrawn",
      "full",
      "maintenance",
      "lost",
      "terminated",
    ].includes(x)
  )
    return "red";
  if (
    [
      "pending",
      "partial",
      "unpaid",
      "late",
      "submitted",
      "in_progress",
      "under_review",
      "draft",
      "waiting",
      "applied",
    ].includes(x)
  )
    return "amber";
  if (
    [
      "shortlisted",
      "offered",
      "ready",
      "documents_verified",
      "test_scheduled",
      "interview_scheduled",
      "issued",
    ].includes(x)
  )
    return "blue";
  return "gray";
};
