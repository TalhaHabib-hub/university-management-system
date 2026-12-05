# Configuration — values YOU must supply

Nothing below is hard-coded. Copy `.env.example` to `backend/.env` and (optionally) `frontend/.env.example` to `frontend/.env`.

| Value                                                                                                                                  | Where                                                         | Required?                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------- |
| MongoDB connection string (`MONGODB_URI`; use a replica set/Atlas for transactions)                                                    | env                                                           | **Yes**                                                       |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (run `node scripts/generate-secrets.js`)                                                     | env                                                           | **Yes**                                                       |
| `CLIENT_URL` (CORS origin)                                                                                                             | env                                                           | **Yes**                                                       |
| University name, logo, address, e-mail (`UNIVERSITY_*`, `VITE_UNIVERSITY_*`)                                                           | env                                                           | Recommended                                                   |
| SMTP host/port/user/pass/from                                                                                                          | env                                                           | Optional (e-mail disabled if empty)                           |
| Payment gateway + keys                                                                                                                 | env                                                           | Optional — **adapter not implemented**, see KNOWN_LIMITATIONS |
| Cloud storage credentials                                                                                                              | env                                                           | Optional — **only local storage implemented**                 |
| Grading bands, pass mark, attendance minimum, credit limits, library rules, admission weights, scholarship rules, late-fee %, currency | Super Admin → System Settings (stored in DB) or `POLICY_JSON` | Defaults are generic placeholders — review them               |
| Fee structures, academic years/semesters (calendar), programs, departments, faculties, campuses, courses                               | in-app (Super Admin / Admission / Finance)                    | **Yes** for real use                                          |
| Custom rules                                                                                                                           | extend `config/policy.ts` and the relevant service            | As needed                                                     |

Production checklist: `NODE_ENV=production`, HTTPS (cookies are `Secure`), strong secrets, do **not** run the seed script, create the first Super Admin with `npm run create-admin` (see DEPLOYMENT.md).
