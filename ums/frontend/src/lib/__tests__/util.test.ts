import { pick, statusTone, humanize, fmtMoney, cls } from "../util";
import { canAccess, navFor } from "../../routes";
describe("util", () => {
  test("pick reads nested paths safely", () => {
    expect(pick({ a: { b: 3 } }, "a.b")).toBe(3);
    expect(pick({ a: null }, "a.b")).toBeUndefined();
  });
  test("statusTone maps statuses", () => {
    expect(statusTone("paid")).toBe("green");
    expect(statusTone("overdue")).toBe("red");
    expect(statusTone("pending")).toBe("amber");
    expect(statusTone("xyz")).toBe("gray");
  });
  test("humanize/fmtMoney/cls", () => {
    expect(humanize("under_review")).toBe("Under Review");
    expect(fmtMoney(1234.5)).toMatch(/1,234\.5|1.234,5/);
    expect(cls("a", false, "b")).toBe("a b");
  });
});
describe("route access (UI mirrors, backend enforces)", () => {
  test("students cannot open admin pages", () => {
    expect(canAccess("/users", "student")).toBe(false);
    expect(canAccess("/student/fees", "student")).toBe(true);
    expect(canAccess("/audit-logs", "teacher")).toBe(false);
    expect(canAccess("/audit-logs", "super_admin")).toBe(true);
  });
  test("every role has a dashboard and its own navigation", () => {
    for (const r of [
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
    ]) {
      const nav = navFor(r);
      expect(nav.some((n) => n.to === "/dashboard")).toBe(true);
      expect(nav.length).toBeGreaterThan(3);
    }
    expect(navFor("student").map((n) => n.to)).not.toEqual(
      navFor("finance").map((n) => n.to),
    );
  });
});
