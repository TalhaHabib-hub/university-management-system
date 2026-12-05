// Browser smoke test: logs in as every demo role and opens every page in its navigation, failing on console/API errors.
// Usage: start API + frontend with demo data, then: npm i -g playwright (or use the repo's) && node scripts/smoke-e2e.js
// Requires the seeded demo accounts (see docs/DEMO_ACCOUNTS.md). Screenshots go to /tmp/shots.
const { chromium } = require("playwright");
const BASE = process.env.BASE_URL || "http://127.0.0.1:5173";
const D = "@demo.ums.local",
  PW = "DemoPass#2025";
const users = {
  super_admin: "admin",
  principal: "principal",
  admission: "admission",
  finance: "finance",
  exam_controller: "exams",
  librarian: "librarian",
  hr: "hr",
  hostel_admin: "hostel",
  transport_admin: "transport",
  hod: "hod.cs",
  teacher: "teacher1",
  student: "student",
  parent: "parent",
};
(async () => {
  const b = await chromium.launch();
  const summary = [];
  for (const [role, em] of Object.entries(users)) {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 850 } });
    const p = await ctx.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push("PAGEERR " + e.message));
    p.on("console", (m) => {
      if (
        m.type() === "error" &&
        !/favicon|fonts\.g|TUNNEL|401 |defaultProps/.test(m.text())
      )
        errs.push("CONSOLE " + m.text().slice(0, 160));
    });
    p.on("response", (r) => {
      const u = r.url();
      if (
        u.includes("/api/") &&
        r.status() >= 400 &&
        !u.includes("/auth/refresh")
      )
        errs.push(`HTTP ${r.status()} ${u.replace(BASE, "")}`);
    });
    await p.goto(BASE + "/login");
    await p.fill("input[type=email]", em + D);
    await p.fill("input[type=password]", PW);
    await p.click('button:has-text("Sign in")');
    await p.waitForURL("**/dashboard", { timeout: 15000 });
    await p.waitForSelector("h1");
    await p.waitForTimeout(1200);
    await p.screenshot({ path: `/tmp/shots/${role}-dashboard.png` });
    const links = await p.$$eval("nav a", (as) =>
      as.map((a) => a.getAttribute("href")),
    );
    for (const l of links) {
      if (l === "/dashboard") continue;
      await p.goto(BASE + l);
      await p.waitForTimeout(900);
      const h = await p
        .$eval("main", (m) => m.innerText.slice(0, 80).replace(/\n/g, " "))
        .catch(() => "?");
      if (/Access denied|Page not found/.test(h))
        errs.push("NAV " + l + " -> " + h);
      if (
        [
          "/student/fees",
          "/student/registration",
          "/marks",
          "/admission/applications",
          "/finance/invoices",
          "/timetable",
        ].includes(l)
      )
        await p.screenshot({
          path: `/tmp/shots/${role}-${l.replace(/\//g, "_")}.png`,
        });
    }
    summary.push({ role, pages: links.length, errs: [...new Set(errs)] });
    await ctx.close();
  }
  await b.close();
  for (const s of summary)
    console.log(
      s.role,
      s.pages,
      s.errs.length ? JSON.stringify(s.errs, null, 1) : "OK",
    );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
