import { z } from "zod";
export const password = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .regex(/[A-Z]/, "Needs an uppercase letter")
  .regex(/[a-z]/, "Needs a lowercase letter")
  .regex(/\d/, "Needs a digit");
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password,
  phone: z.string().optional(),
});
export const forgotSchema = z.object({ email: z.string().email() });
export const resetSchema = z.object({ token: z.string().min(10), password });
export const changePwSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: password,
});
export const oid = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
export const markAttendanceSchema = z.object({
  course: oid,
  date: z.coerce.date(),
  records: z
    .array(
      z.object({
        student: oid,
        status: z.enum(["present", "absent", "late", "excused"]),
      }),
    )
    .min(1),
});
export const marksSchema = z.object({
  marks: z.array(z.object({ student: oid, marks: z.number().min(0) })).min(1),
});
export const enrollSchema = z.object({ course: oid, semester: oid.optional() });
export const paymentSchema = z.object({
  invoice: oid,
  amount: z.number().positive(),
  method: z.enum(["cash", "bank", "card", "online"]).default("cash"),
  reference: z.string().optional(),
});
export const leaveSchema = z.object({
  type: z
    .enum(["annual", "sick", "casual", "unpaid", "maternity", "study"])
    .default("annual"),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  reason: z.string().min(3),
});
export const timetableSchema = z.object({
  semester: oid,
  course: oid,
  teacher: oid,
  program: oid.optional(),
  section: z.string().default("A"),
  day: z.number().int().min(0).max(6),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
  room: z.string().min(1),
  kind: z.enum(["lecture", "lab", "tutorial", "seminar"]).default("lecture"),
});
