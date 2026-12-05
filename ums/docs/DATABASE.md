# Database (MongoDB / Mongoose)

All schemas are in `backend/src/models/index.ts`. Collections by domain:

| Domain             | Collections                                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Organisation       | Campus, Faculty, Department, Program, AcademicYear, Semester                                                     |
| Identity           | User (role, bcrypt hash, lockout), RefreshToken (hashed, TTL), Student, Teacher, Parent                          |
| Academics          | Course (prerequisites), Enrollment, TimetableEntry, Attendance, Assignment (+submissions), Exam, Result, Recheck |
| Admissions         | Application                                                                                                      |
| Finance            | FeeStructure, Scholarship, Invoice, Payment, Refund                                                              |
| Library            | Book, BookLoan (loans + reservations)                                                                            |
| Hostel / Transport | HostelRoom, HostelApplication, Vehicle, TransportRoute, TransportRegistration                                    |
| HR                 | Employee, EmployeeAttendance, JobPosting, LeaveRequest, Payroll                                                  |
| Communication      | Notification, Message, Announcement, Complaint, Document                                                         |
| Governance         | ApprovalRequest, AuditLog, Setting (key/value, holds the policy)                                                 |

## Key relations

- Program → Department → Faculty → Campus
- Student → User, Program, (Semester); Parent → [Student]; Teacher → User, Department
- Course → Program/Department, `prerequisites: [Course]`
- Enrollment → Student, Course, Semester, Teacher (section); one per student/course/semester attempt
- Result → Student, Exam, Course; Exam → Course, Semester
- Invoice → Student (+ FeeStructure, Scholarship); Payment → Invoice; Refund → Payment
- BookLoan → Book, User; HostelApplication → Student, HostelRoom; TransportRegistration → Student, TransportRoute
- AuditLog → User (actor), method, path, status, IP

Indexes: unique e-mail, unique student/employee numbers, TTL on refresh tokens, compound indexes on enrolment and attendance lookups.
