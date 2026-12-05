# Known limitations (honest status)

**Not verified**

- Real MongoDB: tests ran on FerretDB 1.24. Transactions fall back to atomic single-document operations unless a replica set is used.
- SMTP delivery has not been tried against a real mail server.
- Docker files and the deployment procedure are untested; no load/performance testing.

**Not implemented (integration points only)**

- Online payment gateway: `startOnlinePayment` validates configuration and then returns an explicit "not implemented" error. Manual/cash/bank payments recorded by Finance work fully.
- Cloud storage: only the local disk driver exists.
- Multi-campus data exists, but permissions are not campus-scoped.

**UI gaps**

- Timetable is a day-card list with server-side clash detection, not a drag-and-drop grid; no auto-arrange.
- Exam seating and exam-registration APIs exist without dedicated screens.
- Teacher assignment attachments and submission file downloads are not wired into the UI (upload API exists).
- The policy editor is raw JSON.
- PDF reports are plain tables.

**Data model**

- Teachers created via the UI do not get an Employee record, so payroll covers Employees only.
- Socket.IO has no Redis adapter.
- In non-production mode, verification/reset tokens are returned in API responses for convenience (disabled when `NODE_ENV=production`).

**Testing**

- Frontend tests cover utilities and UI components only; the browser smoke script is manual.
