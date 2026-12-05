# University Management System

A full-stack university platform with 13 role-based portals: Super Admin, Principal/VC, Admission, Teacher, Student, HOD, Finance, Exam Controller, Librarian, HR, Hostel Admin, Transport Admin and Parent.

## Features
- Admissions, enrollment (prerequisites, clash and capacity checks), timetable, attendance
- Grading with GPA/CGPA, exam results and rechecks
- Fees, scholarships, payments and refunds
- Library, hostel, transport and HR/payroll
- Real-time notifications, audit logs, PDF/Excel reports
- Role-based dashboards from live data, light and dark mode
- Role permissions enforced on the backend

## Tech Stack
React 18 · TypeScript · Vite · Tailwind CSS · Node.js · Express · MongoDB (Mongoose) · JWT · Socket.IO · Zod · Jest · Vitest

## Getting Started
```bash
# 1. Configure
cp .env.example backend/.env      # set MONGODB_URI and JWT secrets
node scripts/generate-secrets.js

# 2. Backend
cd backend
npm install
npm run seed                      # demo data (development only)
npm run dev                       # API on :5000, docs at /api/docs

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev                       # http://localhost:5173
```

Demo login: `admin@demo.ums.local` / `DemoPass#2025` (demo data only, never use in production).

## Testing
`npm test` in `backend/` and `frontend/`.

## Notes
Online payment gateway and cloud storage are not implemented yet. See `docs/KNOWN_LIMITATIONS.md`.
