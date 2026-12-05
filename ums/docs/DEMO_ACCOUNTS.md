# Demo accounts — DEMO DATA ONLY

Created by `npm run seed` (backend). All e-mails end in **`@demo.ums.local`**, all records are flagged `demo: true`, and the app shows a demo banner when a demo user is signed in. The seeder **refuses to run when `NODE_ENV=production`**. Never use these in a real deployment.

Password for every account: the value of `DEMO_PASSWORD` in your env, default **`DemoPass#2025`**.

| Role                   | E-mail                                         |
| ---------------------- | ---------------------------------------------- |
| Super Admin            | admin@demo.ums.local                           |
| Principal / VC         | principal@demo.ums.local                       |
| Admission Officer      | admission@demo.ums.local                       |
| Finance                | finance@demo.ums.local                         |
| Exam Controller        | exams@demo.ums.local                           |
| Librarian              | librarian@demo.ums.local                       |
| HR                     | hr@demo.ums.local                              |
| Hostel Admin           | hostel@demo.ums.local                          |
| Transport Admin        | transport@demo.ums.local                       |
| HOD (Computer Science) | hod.cs@demo.ums.local                          |
| Teachers               | teacher1@, teacher2@, teacher3@demo.ums.local  |
| Students               | student@, student2@ … student12@demo.ums.local |
| Parent (of `student`)  | parent@demo.ums.local                          |
| Applicants             | applicant1@ … applicant4@demo.ums.local        |

Reset to a clean demo state: `npx tsx src/seed.ts --reset` (**wipes every collection in the configured database**).
