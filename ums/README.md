# University Management System (UMS)

Full-stack MERN + TypeScript platform with **13 role portals** (Super Admin, Principal/VC, Admission, Teacher, Student, HOD, Finance, Exam Controller, Librarian, HR, Hostel Admin, Transport Admin, Parent) covering admissions, enrolment, timetable, attendance, grading/GPA, fees & scholarships, library, hostel, transport, HR/payroll, approvals, notifications (Socket.IO), reports (JSON/PDF/Excel), audit logs and role-based dashboards built from live data.

- **Backend** Node 22 · Express · Mongoose · Zod · JWT (access + rotating httpOnly refresh) · Socket.IO · Swagger/OpenAPI at `/api/docs`
- **Frontend** React 18 · Vite · Tailwind · Recharts · Navy/Gold/White/Warm-Gray theme with dark mode
- **Authorisation is enforced on the backend** (permission map + row-level scoping); the UI only hides what you cannot use.

> Read [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) first: it lists what is untested or not implemented (notably the payment gateway adapter and cloud storage, and that automated tests ran on FerretDB rather than real MongoDB).

## Quick start (development)

Prerequisites: Node 22+, a MongoDB you can reach (local `mongod`, Docker, or Atlas).

```bash
cp .env.example backend/.env           # then edit: MONGODB_URI, secrets…
node scripts/generate-secrets.js       # paste the two JWT secrets into backend/.env
cd backend && npm install && npm run seed     # demo data (dev only, refuses in production)
npm run dev                            # API on :5000, docs at /api/docs
# second terminal
cd frontend && npm install && npm run dev     # http://localhost:5173
```

Sign in with a demo account from [docs/DEMO_ACCOUNTS.md](docs/DEMO_ACCOUNTS.md) (`admin@demo.ums.local`, password `DemoPass#2025` unless you set `DEMO_PASSWORD`). Demo accounts and data are labelled as such in the app.

## Scripts

|       | Backend (`backend/`)                                        | Frontend (`frontend/`) |
| ----- | ----------------------------------------------------------- | ---------------------- |
| dev   | `npm run dev`                                               | `npm run dev`          |
| build | `npm run build`                                             | `npm run build`        |
| test  | `npm test`                                                  | `npm test`             |
| other | `npm run seed`, `npm run create-admin`, `npm run typecheck` |                        |

Browser smoke test (all roles): `node scripts/smoke-e2e.js` (needs Playwright, see docs/TESTING.md).

## Production

Never seed demo data. Create the first admin with `ADMIN_NAME=… ADMIN_EMAIL=… ADMIN_PASSWORD=… npm run create-admin`, then configure programs, departments, fee structures, calendar and policy in the app. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Configuration you must supply

MongoDB URI, JWT secrets, client URL (required); university name/logo/address/email, SMTP, payment gateway keys, cloud-storage credentials, grading/fee/admission/library policy (optional or in-app). Full table: [docs/CONFIGURATION.md](docs/CONFIGURATION.md). No secrets are committed; `.env.example` contains placeholders only.

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [Configuration](docs/CONFIGURATION.md) · [Demo accounts](docs/DEMO_ACCOUNTS.md) · [Testing](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md) · [Design](docs/DESIGN.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md) · API reference: run the server and open `/api/docs` (OpenAPI JSON at `/api/docs/openapi.json`).

## Layout

```
backend/   src/{config,middleware,models,routes,services,seed.ts,create-admin.ts,server.ts}  tests/
frontend/  src/{components,layout,lib,pages,routes.tsx}
scripts/   generate-secrets.js  smoke-e2e.js
docs/      architecture, database, configuration, testing, deployment, limitations
```
