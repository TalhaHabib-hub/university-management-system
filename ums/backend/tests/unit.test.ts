import { gradeFor, gpa, coursePercent } from "../src/services/grading.service";
import { attendancePercent } from "../src/services/attendance.service";
import { computeInvoice, outstanding } from "../src/services/fees.service";
import { calcFine } from "../src/services/library.service";
import { meritScore, canTransition } from "../src/services/admission.service";
import { overlap } from "../src/services/enrollment.service";
import { mayDecide, countDays } from "../src/services/hr.service";
import { can } from "../src/middleware/rbac";
import { defaultPolicy } from "../src/config/policy";

describe("grading", () => {
  test("grade bands + pass mark", () => {
    expect(gradeFor(90, defaultPolicy)).toMatchObject({
      letter: "A",
      points: 4,
      passed: true,
    });
    expect(gradeFor(70, defaultPolicy).letter).toBe("B");
    expect(gradeFor(49.9, defaultPolicy)).toMatchObject({
      letter: "F",
      passed: false,
    });
  });
  test("GPA is credit-weighted", () => {
    expect(
      gpa([
        { credits: 3, points: 4 },
        { credits: 1, points: 2 },
      ]),
    ).toBe(3.5);
    expect(gpa([])).toBe(0);
  });
  test("weighted course percentage", () => {
    expect(
      coursePercent([
        { marks: 40, total: 50, weight: 30 },
        { marks: 60, total: 100, weight: 70 },
      ]),
    ).toBe(66);
  });
});
describe("attendance", () => {
  test("excused sessions excluded", () => {
    expect(
      attendancePercent({ present: 6, late: 1, absent: 3, excused: 5 }),
    ).toBe(70);
    expect(attendancePercent({})).toBe(100);
  });
});
describe("fees", () => {
  test("scholarship discount percent + amount, capped at gross", () => {
    expect(
      computeInvoice([{ amount: 1000 }, { amount: 500 }], { percentOff: 20 }),
    ).toEqual({ gross: 1500, discount: 300, total: 1200 });
    expect(
      computeInvoice([{ amount: 100 }], { percentOff: 50, amountOff: 100 }),
    ).toEqual({ gross: 100, discount: 100, total: 0 });
  });
  test("outstanding never negative", () => {
    expect(outstanding({ total: 100, paid: 120 })).toBe(0);
    expect(outstanding({ total: 100, paid: 40 })).toBe(60);
  });
});
describe("library fines", () => {
  const due = new Date("2025-01-10T00:00:00Z");
  test("no fine on time, per-day when late, capped", () => {
    expect(calcFine(due, new Date("2025-01-09T00:00:00Z"), 1, 100)).toBe(0);
    expect(calcFine(due, new Date("2025-01-15T00:00:00Z"), 2, 100)).toBe(10);
    expect(calcFine(due, new Date("2026-01-15T00:00:00Z"), 2, 100)).toBe(100);
  });
});
describe("admissions", () => {
  test("merit weights", () => {
    expect(
      meritScore(
        { academic: 80, test: 70, interview: 90 },
        defaultPolicy.admission.meritWeights,
      ),
    ).toBe(78);
  });
  test("state machine", () => {
    expect(canTransition("submitted", "under_review")).toBe(true);
    expect(canTransition("submitted", "enrolled")).toBe(false);
    expect(canTransition("rejected", "offered")).toBe(false);
  });
});
describe("timetable overlap", () => {
  test("back-to-back is not an overlap", () => {
    expect(
      overlap(
        { start: "09:00", end: "10:00" },
        { start: "10:00", end: "11:00" },
      ),
    ).toBe(false);
    expect(
      overlap(
        { start: "09:00", end: "10:30" },
        { start: "10:00", end: "11:00" },
      ),
    ).toBe(true);
  });
});
describe("leave", () => {
  test("day count inclusive", () => {
    expect(countDays(new Date("2025-03-01"), new Date("2025-03-03"))).toBe(3);
  });
  test("approval authority", () => {
    const l = { applicant: "u1", applicantRole: "teacher", department: "d1" };
    expect(mayDecide({ id: "h", role: "hod", departmentId: "d1" }, l)).toBe(
      true,
    );
    expect(mayDecide({ id: "h", role: "hod", departmentId: "d2" }, l)).toBe(
      false,
    );
    expect(mayDecide({ id: "p", role: "principal" }, l)).toBe(false);
    expect(
      mayDecide({ id: "p", role: "principal" }, { ...l, applicantRole: "hod" }),
    ).toBe(true);
    expect(mayDecide({ id: "u1", role: "hr" }, l)).toBe(false); // nobody approves their own leave
  });
});
describe("rbac matrix", () => {
  test("student cannot manage org data; finance cannot edit grades", () => {
    expect(can("student", "departments", "create")).toBe(false);
    expect(can("student", "results", "update")).toBe(false);
    expect(can("finance", "results", "update")).toBe(false);
    expect(can("super_admin", "anything", "delete")).toBe(true);
    expect(can("librarian", "books", "create")).toBe(true);
  });
});
