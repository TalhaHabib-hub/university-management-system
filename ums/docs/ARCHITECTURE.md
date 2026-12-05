# Architecture

```
Browser (React 18 + Vite + Tailwind)
   │  REST /api/*  (Bearer access JWT, in memory)      │  Socket.IO (JWT handshake, room user:<id>)
   ▼                                                    ▼
Express API (TypeScript) ── helmet · CORS · rate limit · sanitize · authenticate · audit
   ├─ routes/auth.ts       login, logout, refresh (rotation + reuse detection), register-applicant, verify, reset
   ├─ routes/actions.ts    ~100 business-logic endpoints (admissions, enrolment, grading, fees, library, hostel, HR, reports…)
   ├─ routes/resources.ts  generic CRUD mounts built from services/crud.ts + RBAC permission map
   ├─ routes/files.ts      secure uploads/downloads
   └─ routes/docs.ts       OpenAPI generated from the live routers → /api/docs
   services/*              domain logic (pure functions where possible, unit-tested)
   models/index.ts         Mongoose schemas (see DATABASE.md)
   ▼
MongoDB
```

## Security model

- **Backend-enforced RBAC.** `middleware/rbac.ts` holds `PERMISSIONS` (`resource → role → "crud" letters`). Every route is guarded by `requirePerm`/`requireRole`; the generic CRUD factory additionally applies **row-level scoping** (students see only their own records, teachers only their sections, parents only their children, etc.). The frontend hides menu items for convenience only.
- **Auth.** Short-lived access JWT (default 15 min) + refresh token in an httpOnly, SameSite=Strict cookie (path /api/auth). Refresh tokens are stored **hashed**, rotated on each use; reuse of an old token revokes the whole family. bcrypt cost 12; account lock after 5 failed logins.
- **Hardening.** Zod validation, Mongo operator stripping (`$`/`.` keys), helmet CSP, CORS allow-list, three rate limiters, upload validation (MIME + extension + magic bytes + size cap + random file names), audit log of all mutating requests.
- **Secrets** only from environment; the server refuses to start without JWT secrets of at least 32 characters. The demo seeder refuses to run in production.

## Business logic (services/)

| Area       | Rules implemented                                                                                                                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admission  | state machine (submitted→under_review→shortlisted→offered→accepted→enrolled / rejected / waitlisted), merit score from weighted academic/test/interview, offer expiry, enrolment creates User+Student |
| Enrolment  | prerequisites, credit cap, section capacity, timetable clash, overdue-fee block                                                                                                                       |
| Timetable  | clash detection for room, teacher and class                                                                                                                                                           |
| Attendance | % per course (excused excluded), low-attendance notifications to student/parent                                                                                                                       |
| Grading    | weighted course %, grade bands → points, GPA/CGPA (latest attempt per course), publish, recheck workflow                                                                                              |
| Fees       | invoices from fee structures, scholarship discount, late fee applied once, payment with atomic guard against overpay/double-pay, refunds, scholarship eligibility                                     |
| Library    | issue limits, due dates, fines, reservations, renew                                                                                                                                                   |
| Hostel     | gender-aware, capacity-aware allocation                                                                                                                                                               |
| HR         | leave authority + balance, payroll generation                                                                                                                                                         |
| Approvals  | generic multi-step approval requests                                                                                                                                                                  |
| Reports    | 10 report types → JSON / PDF / XLSX                                                                                                                                                                   |

All thresholds come from the **policy** (`config/policy.ts` → DB `Setting` "policy" → `POLICY_JSON`), never from code constants.

## Real-time

`services/notify.ts` writes a `Notification`, emits `notification` to Socket.IO room `user:<id>` and optionally e-mails. Sockets must present a valid access JWT.

## Frontend

`routes.tsx` is a single registry (path, roles, element, nav group) from which the sidebar and route guards are generated. `ResourcePage` renders list/search/filter/paginate/create/edit/delete from a column+field config; `RefSelect` loads related records. Dashboards call `/api/dashboard` which aggregates live DB data per role. Light/dark theme via CSS variables (Navy / Gold / White / Warm Gray tokens in `tailwind.config.js`).
