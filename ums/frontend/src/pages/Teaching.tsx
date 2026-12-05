import React, { useEffect, useState } from "react";
import { get, list, post, errMsg } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  Async,
  Badge,
  Card,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
  Textarea,
  useAsync,
  useToast,
} from "../components/ui";
import { RefSelect, ResourcePage } from "../components/ResourcePage";
import { fmtDateTime, DAYS, fmtDate } from "../lib/util";

const myCourses = async (teacherId?: string) =>
  (await list("/courses", { limit: 100, active: "true" })).rows.filter(
    (c: any) =>
      !teacherId || (c.instructors || []).some((t: any) => t._id === teacherId),
  );
// ---------------- Mark attendance ----------------
export function MarkAttendance() {
  const { profile, user } = useAuth();
  const { toast } = useToast();
  const courses = useAsync(
    () => myCourses(user!.role === "teacher" ? profile?.teacherId : undefined),
    [profile?.teacherId],
  );
  const [course, setCourse] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!course) return setRows([]);
    setLoading(true);
    setErr("");
    (async () => {
      try {
        const roster = await get(`/courses/${course}/roster`);
        const sheet = await get("/attendance/sheet", { course, date });
        const m = new Map(sheet.map((s: any) => [String(s.student), s.status]));
        setRows(
          roster.map((r: any) => ({
            ...r,
            status: m.get(String(r.student)) || "present",
          })),
        );
      } catch (e) {
        setErr(errMsg(e));
        setRows([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [course, date]);
  const setAll = (s: string) => setRows(rows.map((r) => ({ ...r, status: s })));
  const save = async () => {
    setSaving(true);
    try {
      const r = await post("/attendance/mark", {
        course,
        date,
        records: rows.map((x) => ({ student: x.student, status: x.status })),
      });
      toast(
        "success",
        `Saved ${r.saved} records${r.belowThreshold ? ` · ${r.belowThreshold} student(s) below the attendance minimum were notified` : ""}`,
      );
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <PageHeader
        title="Mark Attendance"
        subtitle="Records can be re-saved for the same date to correct mistakes."
      />
      <Card>
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <Field label="Course">
            <Select value={course} onChange={(e) => setCourse(e.target.value)}>
              <option value="">Select a course…</option>
              {(courses.data || []).map((c: any) => (
                <option key={c._id} value={c._id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date">
            <Input
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          <div className="flex items-end gap-2">
            <button
              className="btn-outline"
              onClick={() => setAll("present")}
              disabled={!rows.length}
            >
              All present
            </button>
            <button
              className="btn-outline"
              onClick={() => setAll("absent")}
              disabled={!rows.length}
            >
              All absent
            </button>
          </div>
        </div>
        {err && (
          <p role="alert" className="mb-3 text-sm text-red-600">
            {err}
          </p>
        )}
        {loading ? (
          <Spinner />
        ) : rows.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px]">
                <thead>
                  <tr>
                    <th className="th">Reg. No</th>
                    <th className="th">Student</th>
                    <th className="th">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
                  {rows.map((r, i) => (
                    <tr key={r.student}>
                      <td className="td">{r.regNo}</td>
                      <td className="td">{r.name}</td>
                      <td className="td">
                        <div role="radiogroup" className="flex gap-1">
                          {["present", "late", "absent", "excused"].map((s) => (
                            <button
                              key={s}
                              role="radio"
                              aria-checked={r.status === s}
                              onClick={() =>
                                setRows(
                                  rows.map((x, j) =>
                                    j === i ? { ...x, status: s } : x,
                                  ),
                                )
                              }
                              className={`rounded-lg px-3 py-1 text-xs font-semibold ${r.status === s ? (s === "absent" ? "bg-red-600 text-white" : s === "present" ? "bg-emerald-600 text-white" : "bg-gold text-navy-deep") : "bg-navy-50 text-ink dark:bg-navy-800"}`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex justify-end">
              <button className="btn-primary" disabled={saving} onClick={save}>
                {saving && <Spinner />}Save attendance
              </button>
            </div>
          </>
        ) : course ? (
          <Empty
            title="No enrolled students"
            hint="Students appear here after they register for this course in the current semester."
          />
        ) : (
          <Empty title="Choose a course" />
        )}
      </Card>
    </>
  );
}
// ---------------- Assignments (teacher) ----------------
export function TeacherAssignments() {
  const { toast } = useToast();
  const [sel, setSel] = useState<any>(null);
  const [subs, setSubs] = useState<any[]>([]);
  const [gm, setGm] = useState<
    Record<string, { marks?: number; feedback?: string }>
  >({});
  const [tick, setTick] = useState(0);
  const open = async (a: any) => {
    setSel(a);
    setSubs(
      await get(`/assignments/${a._id}/submissions`).catch((e) => {
        toast("error", errMsg(e));
        return [];
      }),
    );
  };
  const grade = async (s: any) => {
    const g = gm[s.student._id];
    try {
      await post(`/assignments/${sel._id}/grade`, {
        student: s.student._id,
        marks: g?.marks,
        feedback: g?.feedback,
      });
      toast("success", "Graded");
      open(sel);
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  return (
    <>
      <ResourcePage
        key={tick}
        resource="assignments"
        title="Assignments & Learning Materials"
        singular="Assignment"
        filters={[
          {
            name: "kind",
            label: "Type",
            options: ["assignment", "quiz", "material"].map((v) => ({
              value: v,
              label: v,
            })),
          },
        ]}
        columns={[
          { key: "title", label: "Title" },
          { key: "course.code", label: "Course" },
          { key: "kind", label: "Type", type: "badge" },
          { key: "dueDate", label: "Due", type: "date" },
          { key: "maxMarks", label: "Marks" },
          { key: "submissions", label: "Submissions" },
        ]}
        fields={[
          { name: "title", label: "Title", required: true },
          {
            name: "course",
            label: "Course",
            type: "ref",
            ref: "courses",
            required: true,
            refLabel: (o: any) => `${o.code} — ${o.title}`,
          },
          {
            name: "kind",
            label: "Type",
            type: "select",
            options: ["assignment", "quiz", "material"].map((v) => ({
              value: v,
              label: v,
            })),
          },
          { name: "dueDate", label: "Due date", type: "date" },
          { name: "maxMarks", label: "Max marks", type: "number", min: 1 },
          {
            name: "description",
            label: "Instructions / description",
            type: "textarea",
          },
        ]}
        actions={[{ label: "Submissions", run: (r) => open(r) }]}
      />
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title={`Submissions — ${sel?.title}`}
        wide
      >
        {subs.length ? (
          <div className="space-y-4">
            {subs.map((s) => (
              <div
                key={s.student._id}
                className="rounded-xl border border-navy-100 p-3 dark:border-navy-700"
              >
                <div className="flex justify-between text-sm">
                  <b>
                    {s.student.user?.name} ({s.student.regNo})
                  </b>
                  <span className="text-xs text-ink">
                    {fmtDateTime(s.submittedAt)}
                  </span>
                </div>
                {s.text && (
                  <p className="mt-2 whitespace-pre-wrap text-sm">{s.text}</p>
                )}
                {s.file && (
                  <p className="mt-1 text-xs text-ink">
                    Attachment uploaded (document id {String(s.file)})
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <div className="w-28">
                    <Field label={`Marks / ${sel?.maxMarks}`}>
                      <Input
                        type="number"
                        min={0}
                        max={sel?.maxMarks}
                        defaultValue={s.marks}
                        onChange={(e) =>
                          setGm({
                            ...gm,
                            [s.student._id]: {
                              ...gm[s.student._id],
                              marks: +e.target.value,
                            },
                          })
                        }
                      />
                    </Field>
                  </div>
                  <div className="flex-1">
                    <Field label="Feedback">
                      <Input
                        defaultValue={s.feedback}
                        onChange={(e) =>
                          setGm({
                            ...gm,
                            [s.student._id]: {
                              ...gm[s.student._id],
                              feedback: e.target.value,
                            },
                          })
                        }
                      />
                    </Field>
                  </div>
                  <button className="btn-primary" onClick={() => grade(s)}>
                    Save grade
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty title="No submissions yet" />
        )}
      </Modal>
    </>
  );
}
// ---------------- Marks (teacher/exam controller) ----------------
export function Marks() {
  const { user } = useAuth();
  const { toast } = useToast();
  const exams = useAsync(
    async () => (await list("/exams", { limit: 100, sort: "-date" })).rows,
    [],
  );
  const [ex, setEx] = useState("");
  const [data, setData] = useState<any>(null);
  const [vals, setVals] = useState<Record<string, number | undefined>>({});
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const load = async (id: string) => {
    setEx(id);
    setData(null);
    setErr("");
    if (!id) return;
    try {
      const d = await get(`/exams/${id}/marks`);
      setData(d);
      setVals(Object.fromEntries(d.rows.map((r: any) => [r.student, r.marks])));
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  const canEnter = [
    "teacher",
    "hod",
    "exam_controller",
    "super_admin",
  ].includes(user!.role);
  const canPublish = ["exam_controller", "super_admin"].includes(user!.role);
  const save = async () => {
    setSaving(true);
    try {
      const marks = Object.entries(vals)
        .filter(([, m]) => m !== undefined && !Number.isNaN(m))
        .map(([student, m]) => ({ student, marks: m as number }));
      const r = await post(`/exams/${ex}/marks`, { marks });
      toast(
        "success",
        `Saved ${r.saved} mark(s)${r.skippedPublished ? `, ${r.skippedPublished} already published (locked)` : ""}`,
      );
      load(ex);
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setSaving(false);
    }
  };
  const publish = async () => {
    try {
      const r = await post(`/exams/${ex}/publish`);
      toast(
        "success",
        `Published ${r.published} result(s). Grades and CGPA updated; students notified.`,
      );
      load(ex);
      exams.reload();
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  return (
    <>
      <PageHeader
        title="Marks & Results"
        subtitle="Enter marks, then the Examination Controller publishes them. Publishing recalculates course grades, GPA and CGPA."
      />
      <Card>
        <div className="mb-4 max-w-md">
          <Field label="Exam">
            <Select value={ex} onChange={(e) => load(e.target.value)}>
              <option value="">Select an exam…</option>
              {(exams.data || []).map((e: any) => (
                <option key={e._id} value={e._id}>
                  {e.title} — {e.course?.code}
                  {e.published ? " (published)" : ""}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {err && (
          <p role="alert" className="text-sm text-red-600">
            {err}
          </p>
        )}
        {data ? (
          <>
            <div className="mb-2 text-sm text-ink">
              Total marks: <b>{data.exam.totalMarks}</b> · Weight{" "}
              {data.exam.weight}%
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px]">
                <thead>
                  <tr>
                    <th className="th">Reg. No</th>
                    <th className="th">Student</th>
                    <th className="th">Marks</th>
                    <th className="th">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
                  {data.rows.map((r: any) => (
                    <tr key={r.student}>
                      <td className="td">{r.regNo}</td>
                      <td className="td">{r.name}</td>
                      <td className="td">
                        <Input
                          className="!w-28"
                          type="number"
                          min={0}
                          max={data.exam.totalMarks}
                          disabled={!canEnter || r.status === "published"}
                          value={vals[r.student] ?? ""}
                          onChange={(e) =>
                            setVals({
                              ...vals,
                              [r.student]:
                                e.target.value === ""
                                  ? undefined
                                  : +e.target.value,
                            })
                          }
                          aria-label={`Marks for ${r.name}`}
                        />
                      </td>
                      <td className="td">
                        {r.status ? (
                          <Badge value={r.status} />
                        ) : (
                          <span className="text-ink">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!data.rows.length && <Empty title="No enrolled students" />}
            <div className="mt-4 flex justify-end gap-2">
              {canEnter && (
                <button
                  className="btn-primary"
                  disabled={saving}
                  onClick={save}
                >
                  {saving && <Spinner />}Save marks
                </button>
              )}
              {canPublish && (
                <button className="btn-gold" onClick={publish}>
                  Publish results
                </button>
              )}
            </div>
          </>
        ) : (
          !err && <Empty title="Choose an exam" />
        )}
      </Card>
    </>
  );
}
// ---------------- Timetable ----------------
export function TimetablePage() {
  const { user } = useAuth();
  const [mine, setMine] = useState(
    user!.role === "teacher" || user!.role === "hod",
  );
  const st = useAsync(
    async () =>
      (await get("/timetable", mine ? { mine: "true" } : {})) as any[],
    [mine],
  );
  return (
    <>
      <PageHeader
        title="Timetable"
        subtitle="Weekly class schedule for the current semester"
        actions={
          user!.role === "teacher" || user!.role === "hod" ? (
            <button className="btn-outline" onClick={() => setMine(!mine)}>
              {mine ? "Show all classes" : "Show only mine"}
            </button>
          ) : undefined
        }
      />
      <Async state={st}>
        {(rows: any[]) =>
          !rows.length ? (
            <Card>
              <Empty
                title="No classes scheduled"
                hint="Once timetable entries exist for your courses they appear here."
              />
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {DAYS.map((d, i) => {
                const items = rows.filter((r) => r.day === i);
                if (!items.length) return null;
                return (
                  <Card key={d} title={d}>
                    <ul className="space-y-2">
                      {items.map((r) => (
                        <li
                          key={r._id}
                          className="rounded-xl border-l-4 border-gold bg-navy-50 p-3 text-sm dark:bg-navy-800"
                        >
                          <div className="font-semibold">
                            {r.start} – {r.end} · {r.course?.code}
                          </div>
                          <div>{r.course?.title}</div>
                          <div className="text-xs text-ink">
                            {r.room} · {r.teacher?.user?.name} · {r.kind}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </Card>
                );
              })}
            </div>
          )
        }
      </Async>
    </>
  );
}
export function TimetableBuilder() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<any>({ day: 0, section: "A", kind: "lecture" });
  const [conf, setConf] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const st = useAsync(async () => (await get("/timetable")) as any[], []);
  const sem = useAsync(
    async () => (await list("/semesters", { current: "true" })).rows[0],
    [],
  );
  const body = () => ({ ...v, semester: sem.data?._id, day: +v.day });
  const check = async () => {
    try {
      const r = await post("/timetable/check", body());
      setConf(r.conflicts);
      toast(
        r.ok ? "success" : "error",
        r.ok ? "No conflicts found" : `${r.conflicts.length} conflict(s) found`,
      );
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await post("/timetable", body());
      toast("success", "Class scheduled");
      setOpen(false);
      setConf([]);
      st.reload();
    } catch (x: any) {
      const d = x?.response?.data?.details;
      if (Array.isArray(d) && d[0]?.type) setConf(d);
      toast("error", errMsg(x));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    try {
      await (await import("../lib/api")).del(`/timetable/${id}`);
      st.reload();
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  return (
    <>
      <PageHeader
        title="Timetable Builder"
        subtitle={
          sem.data
            ? `Semester: ${sem.data.name}. Room, teacher and class clashes are detected before saving.`
            : "No current semester set"
        }
        actions={
          <button
            className="btn-primary"
            disabled={!sem.data}
            onClick={() => {
              setV({ day: 0, section: "A", kind: "lecture" });
              setConf([]);
              setOpen(true);
            }}
          >
            Schedule a class
          </button>
        }
      />
      <Async state={st}>
        {(rows: any[]) =>
          rows.length ? (
            <Card className="!p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px]">
                  <thead className="bg-navy-50/60 dark:bg-navy-800/60">
                    <tr>
                      {[
                        "Day",
                        "Time",
                        "Course",
                        "Teacher",
                        "Room",
                        "Type",
                        "",
                      ].map((h) => (
                        <th key={h} className="th">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
                    {rows.map((r) => (
                      <tr key={r._id}>
                        <td className="td">{DAYS[r.day]}</td>
                        <td className="td">
                          {r.start}–{r.end}
                        </td>
                        <td className="td">{r.course?.code}</td>
                        <td className="td">{r.teacher?.user?.name}</td>
                        <td className="td">{r.room}</td>
                        <td className="td">
                          <Badge value={r.kind} tone="blue" />
                        </td>
                        <td className="td text-right">
                          <button
                            className="btn-outline !py-1 !text-red-600"
                            onClick={() => remove(r._id)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : (
            <Card>
              <Empty title="No classes scheduled yet" />
            </Card>
          )
        }
      </Async>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Schedule a class"
        wide
      >
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Course *">
              <RefSelect
                resource="courses"
                required
                value={v.course}
                onChange={(x) => setV({ ...v, course: x })}
              />
            </Field>
            <Field label="Teacher *">
              <RefSelect
                resource="teachers"
                required
                value={v.teacher}
                onChange={(x) => setV({ ...v, teacher: x })}
              />
            </Field>
            <Field label="Program (class)">
              <RefSelect
                resource="programs"
                value={v.program}
                onChange={(x) => setV({ ...v, program: x })}
              />
            </Field>
            <Field label="Section">
              <Input
                value={v.section}
                onChange={(e) => setV({ ...v, section: e.target.value })}
              />
            </Field>
            <Field label="Day">
              <Select
                value={v.day}
                onChange={(e) => setV({ ...v, day: e.target.value })}
              >
                {DAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Room *">
              <Input
                required
                value={v.room || ""}
                onChange={(e) => setV({ ...v, room: e.target.value })}
              />
            </Field>
            <Field label="Start *">
              <Input
                type="time"
                required
                value={v.start || ""}
                onChange={(e) => setV({ ...v, start: e.target.value })}
              />
            </Field>
            <Field label="End *">
              <Input
                type="time"
                required
                value={v.end || ""}
                onChange={(e) => setV({ ...v, end: e.target.value })}
              />
            </Field>
            <Field label="Type">
              <Select
                value={v.kind}
                onChange={(e) => setV({ ...v, kind: e.target.value })}
              >
                {["lecture", "lab", "tutorial", "seminar"].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
            </Field>
          </div>
          {conf.length > 0 && (
            <ul
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
            >
              {conf.map((c, i) => (
                <li key={i}>• {c.message}</li>
              ))}
            </ul>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-outline" onClick={check}>
              Check conflicts
            </button>
            <button className="btn-primary" disabled={busy}>
              {busy && <Spinner />}Save
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
