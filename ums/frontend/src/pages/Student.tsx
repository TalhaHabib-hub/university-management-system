import React, { useState } from "react";
import {
  Download,
  Upload,
  CheckCircle2,
  Circle,
  BookPlus,
  X,
} from "lucide-react";
import { get, list, post, download, upload, errMsg, del } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  Async,
  Badge,
  Card,
  Confirm,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchBox,
  Select,
  Spinner,
  StatCard,
  Tabs,
  Textarea,
  useAsync,
  useToast,
} from "../components/ui";
import { RefSelect } from "../components/ResourcePage";
import { fmtDate, fmtDateTime, fmtMoney, humanize, DAYS } from "../lib/util";

const NeedProfile = ({ children }: { children: React.ReactNode }) => {
  const { profile } = useAuth();
  if (!profile?.studentId)
    return (
      <Card>
        <Empty
          title="Student profile not available yet"
          hint="This page unlocks once your admission is completed and you are enrolled. Use the Admission page to apply."
        />
      </Card>
    );
  return <>{children}</>;
};
const Table = ({
  head,
  children,
}: {
  head: string[];
  children: React.ReactNode;
}) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-[560px]">
      <thead className="bg-navy-50/60 dark:bg-navy-800/60">
        <tr>
          {head.map((h) => (
            <th key={h} className="th">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
        {children}
      </tbody>
    </table>
  </div>
);

// ---------------- Admission ----------------
const STEPS = [
  "submitted",
  "under_review",
  "documents_verified",
  "shortlisted",
  "offered",
  "accepted",
  "enrolled",
];
export function Admission() {
  const { profile, reloadMe } = useAuth();
  const { toast } = useToast();
  const st = useAsync(
    async () => (await list("/applications", { limit: 20 })).rows,
    [],
  );
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [v, setV] = useState<any>({
    personal: {},
    academic: {},
    documents: [],
  });
  const [elig, setElig] = useState<any>(null);
  const [up, setUp] = useState(false);
  const check = async (program?: string, pct?: number) => {
    if (!program) return setElig(null);
    try {
      setElig(
        await get("/applications/eligibility", { program, percentage: pct }),
      );
    } catch {
      setElig(null);
    }
  };
  const onFile = async (f?: File) => {
    if (!f) return;
    setUp(true);
    try {
      const d = await upload(f, { category: "admission" });
      setV((x: any) => ({
        ...x,
        documents: [...x.documents, { name: f.name, doc: d._id }],
      }));
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setUp(false);
    }
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("create");
    try {
      const a = await post("/applications", {
        program: v.program,
        preference2: v.preference2,
        personal: { ...v.personal, fullName: v.personal.fullName },
        academic: v.academic,
        documents: v.documents,
      });
      toast("success", "Draft saved. Review and submit it from the list.");
      setOpen(false);
      st.reload();
    } catch (x) {
      toast("error", errMsg(x));
    } finally {
      setBusy("");
    }
  };
  const act = async (id: string, what: string) => {
    setBusy(id + what);
    try {
      await post(`/applications/${id}/${what}`);
      toast("success", "Done");
      st.reload();
      if (what === "accept") reloadMe();
    } catch (x) {
      toast("error", errMsg(x));
    } finally {
      setBusy("");
    }
  };
  if (profile?.studentId)
    return (
      <>
        <PageHeader title="Admission" />
        <Card>
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            <div>
              <div className="font-semibold">You are an enrolled student.</div>
              <div className="text-sm text-ink">
                Your admission is complete. Use the other pages in “My Studies”.
              </div>
            </div>
          </div>
        </Card>
      </>
    );
  const set = (k: string, k2: string, val: any) =>
    setV((x: any) => ({ ...x, [k]: { ...x[k], [k2]: val } }));
  return (
    <>
      <PageHeader
        title="Admission"
        subtitle="Apply to a program and track your application"
        actions={
          <button
            className="btn-primary"
            onClick={() => {
              setV({ personal: {}, academic: {}, documents: [] });
              setElig(null);
              setOpen(true);
            }}
          >
            <BookPlus className="h-4 w-4" />
            New application
          </button>
        }
      />
      <Async state={st}>
        {(rows: any[]) =>
          rows.length === 0 ? (
            <Card>
              <Empty
                title="No applications yet"
                hint="Start a new application. You'll upload documents, then submit for review."
              />
            </Card>
          ) : (
            <div className="space-y-4">
              {rows.map((a) => {
                const idx = STEPS.indexOf(a.status);
                return (
                  <Card
                    key={a._id}
                    title={`${a.program?.name} — ${a.appNo}`}
                    action={<Badge value={a.status} />}
                  >
                    {a.status !== "rejected" &&
                      a.status !== "withdrawn" &&
                      a.status !== "draft" && (
                        <ol className="mb-4 flex flex-wrap gap-x-4 gap-y-2">
                          {STEPS.map((s, i) => (
                            <li
                              key={s}
                              className="flex items-center gap-1 text-xs"
                            >
                              {i <= idx ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              ) : (
                                <Circle className="h-4 w-4 text-navy-200" />
                              )}
                              <span
                                className={
                                  i <= idx ? "font-semibold" : "text-ink"
                                }
                              >
                                {humanize(s)}
                              </span>
                            </li>
                          ))}
                        </ol>
                      )}
                    <dl className="grid gap-2 text-sm sm:grid-cols-3">
                      <div>
                        <dt className="label">Applicant</dt>
                        {a.personal?.fullName}
                      </div>
                      <div>
                        <dt className="label">Previous %</dt>
                        {a.academic?.percentage ?? "—"}
                      </div>
                      <div>
                        <dt className="label">Documents</dt>
                        {a.documents?.length} (
                        {a.documents?.filter((d: any) => d.verified).length}{" "}
                        verified)
                      </div>
                      {a.testSlot?.date && (
                        <div>
                          <dt className="label">Admission test</dt>
                          {fmtDateTime(a.testSlot.date)} {a.testSlot.venue}
                        </div>
                      )}
                      {a.interview?.date && (
                        <div>
                          <dt className="label">Interview</dt>
                          {fmtDateTime(a.interview.date)} {a.interview.venue}
                        </div>
                      )}
                      {a.offerLetterNo && (
                        <div>
                          <dt className="label">Offer letter no.</dt>
                          {a.offerLetterNo}
                        </div>
                      )}
                      {a.meritRank && (
                        <div>
                          <dt className="label">Merit rank</dt>
                          {a.meritRank}
                        </div>
                      )}
                    </dl>
                    {a.history?.length > 0 && (
                      <details className="mt-3 text-sm">
                        <summary className="cursor-pointer font-semibold">
                          History
                        </summary>
                        <ul className="mt-2 space-y-1 text-ink">
                          {a.history.map((h: any, i: number) => (
                            <li key={i}>
                              {fmtDateTime(h.at)} — {humanize(h.status)}{" "}
                              {h.note && `(${h.note})`}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    <div className="mt-4 flex flex-wrap gap-2">
                      {a.status === "draft" && (
                        <button
                          className="btn-primary"
                          disabled={!!busy}
                          onClick={() => act(a._id, "submit")}
                        >
                          {busy === a._id + "submit" && <Spinner />}Submit
                          application
                        </button>
                      )}
                      {a.status === "offered" && (
                        <button
                          className="btn-gold"
                          disabled={!!busy}
                          onClick={() => act(a._id, "accept")}
                        >
                          Accept offer
                        </button>
                      )}
                      {!["rejected", "withdrawn", "enrolled"].includes(
                        a.status,
                      ) && (
                        <button
                          className="btn-outline"
                          disabled={!!busy}
                          onClick={() => act(a._id, "withdraw")}
                        >
                          Withdraw
                        </button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )
        }
      </Async>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New admission application"
        wide
      >
        <form onSubmit={create} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Program *">
              <RefSelect
                resource="programs"
                required
                value={v.program}
                onChange={(x) => {
                  setV({ ...v, program: x });
                  check(x, v.academic.percentage);
                }}
              />
            </Field>
            <Field label="Second preference">
              <RefSelect
                resource="programs"
                value={v.preference2}
                onChange={(x) => setV({ ...v, preference2: x })}
              />
            </Field>
            <Field label="Full name *">
              <Input
                required
                value={v.personal.fullName || ""}
                onChange={(e) => set("personal", "fullName", e.target.value)}
              />
            </Field>
            <Field label="Phone *">
              <Input
                required
                value={v.personal.phone || ""}
                onChange={(e) => set("personal", "phone", e.target.value)}
              />
            </Field>
            <Field label="Date of birth">
              <Input
                type="date"
                value={v.personal.dob || ""}
                onChange={(e) => set("personal", "dob", e.target.value)}
              />
            </Field>
            <Field label="Gender">
              <Select
                value={v.personal.gender || ""}
                onChange={(e) => set("personal", "gender", e.target.value)}
              >
                <option value="">Select…</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="Address">
              <Input
                value={v.personal.address || ""}
                onChange={(e) => set("personal", "address", e.target.value)}
              />
            </Field>
            <Field label="Family income (for need-based aid)">
              <Input
                type="number"
                min={0}
                value={v.personal.familyIncome ?? ""}
                onChange={(e) =>
                  set(
                    "personal",
                    "familyIncome",
                    e.target.value === "" ? undefined : +e.target.value,
                  )
                }
              />
            </Field>
            <Field label="Previous institution">
              <Input
                value={v.academic.previousInstitution || ""}
                onChange={(e) =>
                  set("academic", "previousInstitution", e.target.value)
                }
              />
            </Field>
            <Field label="Previous percentage *">
              <Input
                type="number"
                min={0}
                max={100}
                step="0.01"
                required
                value={v.academic.percentage ?? ""}
                onChange={(e) => {
                  const n = e.target.value === "" ? undefined : +e.target.value;
                  set("academic", "percentage", n);
                  check(v.program, n);
                }}
              />
            </Field>
          </div>
          {elig && (
            <div
              role="status"
              className={`rounded-lg p-3 text-sm ${elig.eligible ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}
            >
              {elig.eligible
                ? `You meet the minimum requirement (${elig.minPercentage}%).`
                : elig.reasons.join("; ")}
            </div>
          )}
          <div>
            <span className="label">
              Supporting documents (PDF, PNG, JPG, DOCX — max 5 MB)
            </span>
            <label className="btn-outline cursor-pointer">
              <Upload className="h-4 w-4" />
              {up ? "Uploading…" : "Add document"}
              <input
                type="file"
                className="hidden"
                accept=".pdf,.png,.jpg,.jpeg,.docx"
                onChange={(e) => {
                  onFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <ul className="mt-2 space-y-1 text-sm">
              {v.documents.map((d: any, i: number) => (
                <li
                  key={i}
                  className="flex items-center justify-between rounded-lg bg-navy-50 px-3 py-1 dark:bg-navy-800"
                >
                  {d.name}
                  <button
                    type="button"
                    aria-label="Remove"
                    onClick={() =>
                      setV({
                        ...v,
                        documents: v.documents.filter(
                          (_: any, j: number) => j !== i,
                        ),
                      })
                    }
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button className="btn-primary" disabled={busy === "create"}>
              {busy === "create" && <Spinner />}Save draft
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
// ---------------- Registration ----------------
export function Registration() {
  const { toast } = useToast();
  const st = useAsync(() => get("/registration/available"), []);
  const enr = useAsync(
    async () =>
      (await list("/enrollments", { status: "enrolled", limit: 50 })).rows,
    [],
  );
  const [busy, setBusy] = useState("");
  const [q, setQ] = useState("");
  const reg = async (c: any) => {
    setBusy(c._id);
    try {
      await post("/enrollments/register", { course: c._id });
      toast("success", `Registered for ${c.code}`);
      st.reload();
      enr.reload();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy("");
    }
  };
  const drop = async (e: any) => {
    setBusy(e._id);
    try {
      await post(`/enrollments/${e._id}/drop`);
      toast("success", "Course dropped");
      st.reload();
      enr.reload();
    } catch (x) {
      toast("error", errMsg(x));
    } finally {
      setBusy("");
    }
  };
  return (
    <NeedProfile>
      <PageHeader
        title="Course Registration"
        subtitle="Prerequisites, seat limits, credit limits and timetable clashes are checked automatically."
      />
      <Async state={st}>
        {(d: any) => (
          <div className="space-y-6">
            {!d.semester ? (
              <Card>
                <Empty title="No active semester" />
              </Card>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <StatCard
                    label="Semester"
                    value={d.semester.name}
                    hint={d.open ? "Registration open" : "Registration closed"}
                  />
                  <StatCard
                    label="Registered courses"
                    value={enr.data?.length ?? "…"}
                  />
                  <StatCard
                    label="Registered credits"
                    value={(enr.data || []).reduce(
                      (s: number, e: any) => s + (e.course?.credits || 0),
                      0,
                    )}
                  />
                </div>
                <Card
                  title="Available courses"
                  action={
                    <div className="w-56">
                      <SearchBox
                        value={q}
                        onChange={setQ}
                        placeholder="Filter…"
                      />
                    </div>
                  }
                >
                  <Table
                    head={[
                      "Course",
                      "Credits",
                      "Prerequisites",
                      "Seats left",
                      "",
                    ]}
                  >
                    {d.courses
                      .filter(
                        (c: any) =>
                          !q ||
                          `${c.code} ${c.title}`
                            .toLowerCase()
                            .includes(q.toLowerCase()),
                      )
                      .map((c: any) => (
                        <tr key={c._id}>
                          <td className="td">
                            <div className="font-semibold">{c.code}</div>
                            <div className="text-xs text-ink">{c.title}</div>
                          </td>
                          <td className="td">{c.credits}</td>
                          <td className="td">
                            {c.prerequisites
                              ?.map((p: any) => p.code)
                              .join(", ") || "—"}
                          </td>
                          <td className="td">
                            {c.seatsLeft > 0 ? (
                              c.seatsLeft
                            ) : (
                              <Badge value="full" />
                            )}
                          </td>
                          <td className="td text-right">
                            {c.registered ? (
                              <Badge value="enrolled" />
                            ) : (
                              <button
                                className="btn-primary !py-1"
                                disabled={!d.open || busy === c._id}
                                onClick={() => reg(c)}
                              >
                                {busy === c._id && <Spinner />}Register
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                  </Table>
                </Card>
                <Card title="My registered courses">
                  {enr.data?.length ? (
                    <Table head={["Course", "Credits", ""]}>
                      {enr.data.map((e: any) => (
                        <tr key={e._id}>
                          <td className="td">
                            {e.course?.code} — {e.course?.title}
                          </td>
                          <td className="td">{e.course?.credits}</td>
                          <td className="td text-right">
                            <button
                              className="btn-outline !py-1"
                              disabled={!d.open || busy === e._id}
                              onClick={() => drop(e)}
                            >
                              Drop
                            </button>
                          </td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <Empty title="No courses registered yet" />
                  )}
                </Card>
              </>
            )}
          </div>
        )}
      </Async>
    </NeedProfile>
  );
}
export function MyCourses() {
  const st = useAsync(
    async () =>
      (await list("/enrollments", { limit: 100, sort: "-createdAt" })).rows,
    [],
  );
  return (
    <NeedProfile>
      <PageHeader
        title="My Courses"
        subtitle="Your enrollment history and grades"
      />
      <Card>
        <Async state={st}>
          {(rows: any[]) =>
            rows.length ? (
              <Table
                head={[
                  "Semester",
                  "Course",
                  "Credits",
                  "Status",
                  "Marks %",
                  "Grade",
                ]}
              >
                {rows.map((e) => (
                  <tr key={e._id}>
                    <td className="td">{e.semester?.name}</td>
                    <td className="td">
                      {e.course?.code} — {e.course?.title}
                    </td>
                    <td className="td">{e.course?.credits}</td>
                    <td className="td">
                      <Badge value={e.status} />
                    </td>
                    <td className="td">{e.marks ?? "—"}</td>
                    <td className="td font-semibold">{e.grade ?? "—"}</td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty title="No enrollments yet" />
            )
          }
        </Async>
      </Card>
    </NeedProfile>
  );
}
// ---------------- Assignments ----------------
export function StudentAssignments() {
  const { toast } = useToast();
  const st = useAsync(
    async () => (await list("/assignments", { limit: 100 })).rows,
    [],
  );
  const [sel, setSel] = useState<any>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<any>(null);
  const [mine, setMine] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const open = async (a: any) => {
    setSel(a);
    setText("");
    setFile(null);
    setMine(
      a.kind === "material"
        ? null
        : await get(`/assignments/${a._id}/mine`).catch(() => null),
    );
  };
  const submit = async () => {
    setBusy(true);
    try {
      await post(`/assignments/${sel._id}/submit`, {
        text: text || undefined,
        file: file?._id,
      });
      toast("success", "Submitted");
      setSel(null);
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <NeedProfile>
      <PageHeader title="Assignments & Learning Materials" />
      <Async state={st}>
        {(rows: any[]) =>
          rows.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {rows.map((a) => (
                <Card
                  key={a._id}
                  title={a.title}
                  action={
                    <Badge
                      value={a.kind}
                      tone={a.kind === "material" ? "blue" : "amber"}
                    />
                  }
                >
                  <div className="text-xs text-ink">
                    {a.course?.code} — {a.course?.title}
                  </div>
                  <p className="mt-2 text-sm">{a.description}</p>
                  <div className="mt-3 flex items-center justify-between text-sm">
                    <span>
                      {a.dueDate ? `Due ${fmtDate(a.dueDate)}` : ""}
                      {a.kind !== "material" && ` · ${a.maxMarks} marks`}
                    </span>
                    <button
                      className="btn-outline !py-1"
                      onClick={() => open(a)}
                    >
                      {a.kind === "material" ? "View" : "Open / submit"}
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <Empty title="No assignments" />
            </Card>
          )
        }
      </Async>
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title={sel?.title || ""}
        footer={
          sel?.kind !== "material" && (
            <>
              <button className="btn-ghost" onClick={() => setSel(null)}>
                Close
              </button>
              <button
                className="btn-primary"
                disabled={busy || (!text && !file)}
                onClick={submit}
              >
                {busy && <Spinner />}Submit
              </button>
            </>
          )
        }
      >
        <p className="text-sm">{sel?.description}</p>
        {sel?.kind !== "material" && (
          <div className="mt-4 space-y-3">
            {mine && (
              <div className="rounded-lg bg-navy-50 p-3 text-sm dark:bg-navy-800">
                Last submitted {fmtDateTime(mine.submittedAt)}
                {mine.marks !== undefined && (
                  <>
                    {" "}
                    —{" "}
                    <b>
                      {mine.marks}/{sel?.maxMarks}
                    </b>
                  </>
                )}
                {mine.feedback && (
                  <div className="mt-1 text-ink">Feedback: {mine.feedback}</div>
                )}
              </div>
            )}
            <Field label="Answer text">
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <label className="btn-outline cursor-pointer">
              <Upload className="h-4 w-4" />
              {file ? file.name : "Attach file"}
              <input
                type="file"
                className="hidden"
                accept=".pdf,.png,.jpg,.jpeg,.docx"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f)
                    try {
                      setFile(await upload(f, { category: "assignment" }));
                    } catch (x) {
                      toast("error", errMsg(x));
                    }
                }}
              />
            </label>
          </div>
        )}
      </Modal>
    </NeedProfile>
  );
}
// ---------------- Attendance ----------------
export function StudentAttendance() {
  const { profile } = useAuth();
  const st = useAsync(() => get("/attendance/summary"), []);
  const policy = useAsync(() => get("/policy"), []);
  return (
    <NeedProfile>
      <PageHeader
        title="Attendance"
        subtitle={
          policy.data
            ? `Minimum required: ${policy.data.attendance.minPercent}%. Excused sessions are not counted.`
            : ""
        }
      />
      <Async state={st}>
        {(rows: any[]) =>
          rows.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {rows.map((r) => (
                <Card
                  key={r.course._id}
                  title={`${r.course.code} — ${r.course.title}`}
                  action={
                    <Badge
                      value={r.belowThreshold ? "Below minimum" : "On track"}
                      tone={r.belowThreshold ? "red" : "green"}
                    />
                  }
                >
                  <div className="mb-2 flex items-end justify-between">
                    <span className="font-display text-3xl font-bold">
                      {r.percent}%
                    </span>
                    <span className="text-xs text-ink">
                      {r.present} present · {r.late} late · {r.absent} absent ·{" "}
                      {r.excused} excused
                    </span>
                  </div>
                  <div
                    className="h-3 overflow-hidden rounded-full bg-navy-100 dark:bg-navy-700"
                    role="progressbar"
                    aria-valuenow={r.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className={`h-full rounded-full ${r.belowThreshold ? "bg-red-500" : "bg-gold"}`}
                      style={{ width: `${Math.min(100, r.percent)}%` }}
                    />
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <Empty title="No attendance recorded yet" />
            </Card>
          )
        }
      </Async>
    </NeedProfile>
  );
}
// ---------------- Results ----------------
export function Results() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const sid = profile?.studentId;
  const gpa = useAsync(
    () => (sid ? get(`/students/${sid}/gpa`) : Promise.resolve(null)),
    [sid],
  );
  const rs = useAsync(
    async () =>
      (await list("/results", { limit: 100, sort: "-createdAt" })).rows,
    [],
  );
  const [rc, setRc] = useState<any>(null);
  const [reason, setReason] = useState("");
  const send = async () => {
    try {
      await post("/rechecks", { result: rc._id, reason });
      toast("success", "Recheck requested");
      setRc(null);
      setReason("");
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  return (
    <NeedProfile>
      <PageHeader
        title="Results & Transcript"
        actions={
          <button
            className="btn-gold"
            onClick={() =>
              download(`/students/${sid}/transcript`, "transcript.pdf", {
                format: "pdf",
              }).catch((e) => toast("error", errMsg(e)))
            }
          >
            <Download className="h-4 w-4" />
            Download transcript (PDF)
          </button>
        }
      />
      <Async state={gpa}>
        {(g: any) =>
          g && (
            <div className="mb-6 space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <StatCard label="CGPA" value={g.cgpa.toFixed(2)} />
                <StatCard label="Credits earned" value={g.creditsEarned} />
                <StatCard label="Semesters graded" value={g.semesters.length} />
              </div>
              {g.semesters.map((s: any) => (
                <Card
                  key={s.semester}
                  title={s.semester}
                  action={
                    <span className="text-sm font-semibold">
                      GPA {s.gpa.toFixed(2)} · {s.credits} credits
                    </span>
                  }
                >
                  <Table
                    head={["Course", "Credits", "Marks %", "Grade", "Points"]}
                  >
                    {s.courses.map((c: any) => (
                      <tr key={c.code}>
                        <td className="td">
                          {c.code} — {c.title}
                        </td>
                        <td className="td">{c.credits}</td>
                        <td className="td">{c.marks}</td>
                        <td className="td font-semibold">{c.grade}</td>
                        <td className="td">{c.points}</td>
                      </tr>
                    ))}
                  </Table>
                </Card>
              ))}
            </div>
          )
        }
      </Async>
      <Card title="Published exam results">
        <Async state={rs}>
          {(rows: any[]) =>
            rows.length ? (
              <Table head={["Exam", "Course", "Marks", ""]}>
                {rows.map((r) => (
                  <tr key={r._id}>
                    <td className="td">{r.exam?.title}</td>
                    <td className="td">{r.course?.code}</td>
                    <td className="td">
                      {r.marks} / {r.exam?.totalMarks}
                    </td>
                    <td className="td text-right">
                      <button
                        className="btn-outline !py-1"
                        onClick={() => setRc(r)}
                      >
                        Request recheck
                      </button>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty title="No published results yet" />
            )
          }
        </Async>
      </Card>
      <Modal
        open={!!rc}
        onClose={() => setRc(null)}
        title="Request rechecking"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setRc(null)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={reason.length < 3}
              onClick={send}
            >
              Submit request
            </button>
          </>
        }
      >
        <p className="mb-3 text-sm">
          {rc?.exam?.title}: {rc?.marks}/{rc?.exam?.totalMarks}
        </p>
        <Field label="Reason">
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
      </Modal>
    </NeedProfile>
  );
}
// ---------------- Fees & scholarships ----------------
export function Fees({ student }: { student?: string }) {
  const { profile } = useAuth();
  const { toast } = useToast();
  const sid = student || profile?.studentId;
  const [tab, setTab] = useState("invoices");
  const isParent = !!student;
  const bal = useAsync(
    () => (sid ? get(`/invoices/balance/${sid}`) : Promise.resolve(null)),
    [sid],
  );
  const inv = useAsync(
    async () =>
      (await list("/invoices", { limit: 50, ...(student ? { student } : {}) }))
        .rows,
    [student],
  );
  const pay = useAsync(
    async () =>
      (await list("/payments", { limit: 50, ...(student ? { student } : {}) }))
        .rows,
    [student],
  );
  const sch = useAsync(
    () =>
      isParent
        ? Promise.resolve([])
        : get("/scholarships/eligibility").catch(() => []),
    [],
  );
  const [rf, setRf] = useState<any>(null);
  const [amt, setAmt] = useState(0);
  const [reason, setReason] = useState("");
  const online = async (i: any) => {
    try {
      await post("/payments/online", {
        invoice: i._id,
        amount: i.total - i.paid,
      });
    } catch (e) {
      toast("info", errMsg(e));
    }
  };
  const refund = async () => {
    try {
      await post("/refunds/request", { invoice: rf._id, amount: amt, reason });
      toast("success", "Refund requested");
      setRf(null);
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  const apply = async (s: any) => {
    try {
      await post(`/scholarships/${s._id}/apply`);
      toast("success", "Application submitted");
      sch.reload();
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  return (
    <>
      {!isParent && <PageHeader title="Fees & Scholarships" />}
      <Async state={bal}>
        {(b: any) =>
          b && (
            <div className="mb-6 grid gap-4 sm:grid-cols-4">
              <StatCard label="Billed" value={fmtMoney(b.billed)} />
              <StatCard label="Paid" value={fmtMoney(b.paid)} />
              <StatCard label="Outstanding" value={fmtMoney(b.outstanding)} />
              <StatCard label="Overdue invoices" value={b.overdue} />
            </div>
          )
        }
      </Async>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "invoices", label: "Invoices" },
          { id: "payments", label: "Payment history" },
          ...(isParent ? [] : [{ id: "scholarships", label: "Scholarships" }]),
        ]}
      />
      {tab === "invoices" && (
        <Card>
          <Async state={inv}>
            {(rows: any[]) =>
              rows.length ? (
                <Table
                  head={[
                    "Invoice",
                    "Semester",
                    "Total",
                    "Paid",
                    "Due date",
                    "Status",
                    "",
                  ]}
                >
                  {rows.map((i) => (
                    <tr key={i._id}>
                      <td className="td">
                        <div className="font-semibold">{i.invoiceNo}</div>
                        <div className="text-xs text-ink">
                          {(i.items || [])
                            .map((x: any) => `${x.title} ${x.amount}`)
                            .join(", ")}
                          {i.discount ? ` · discount ${i.discount}` : ""}
                          {i.lateFee ? ` · late fee ${i.lateFee}` : ""}
                        </div>
                      </td>
                      <td className="td">{i.semester?.name}</td>
                      <td className="td">{fmtMoney(i.total)}</td>
                      <td className="td">{fmtMoney(i.paid)}</td>
                      <td className="td">{fmtDate(i.dueDate)}</td>
                      <td className="td">
                        <Badge value={i.status} />
                      </td>
                      <td className="td text-right whitespace-nowrap">
                        {!isParent &&
                          ["unpaid", "partial", "overdue"].includes(
                            i.status,
                          ) && (
                            <button
                              className="btn-gold !py-1"
                              onClick={() => online(i)}
                            >
                              Pay online
                            </button>
                          )}{" "}
                        {!isParent && i.paid > 0 && (
                          <button
                            className="btn-outline !py-1"
                            onClick={() => {
                              setRf(i);
                              setAmt(i.paid);
                            }}
                          >
                            Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty title="No invoices" />
              )
            }
          </Async>
        </Card>
      )}
      {tab === "payments" && (
        <Card>
          <Async state={pay}>
            {(rows: any[]) =>
              rows.length ? (
                <Table head={["Date", "Invoice", "Amount", "Method", "Status"]}>
                  {rows.map((p) => (
                    <tr key={p._id}>
                      <td className="td">{fmtDateTime(p.createdAt)}</td>
                      <td className="td">{p.invoice?.invoiceNo}</td>
                      <td className="td">{fmtMoney(p.amount)}</td>
                      <td className="td">{humanize(p.method)}</td>
                      <td className="td">
                        <Badge value={p.status} />
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty title="No payments yet" />
              )
            }
          </Async>
        </Card>
      )}
      {tab === "scholarships" && (
        <Async state={sch}>
          {(rows: any[]) => (
            <div className="grid gap-4 md:grid-cols-2">
              {rows.map((r) => (
                <Card
                  key={r.scholarship._id}
                  title={r.scholarship.name}
                  action={
                    r.status ? (
                      <Badge value={r.status} />
                    ) : (
                      <Badge
                        value={r.eligible ? "eligible" : "not eligible"}
                        tone={r.eligible ? "green" : "gray"}
                      />
                    )
                  }
                >
                  <p className="text-sm">
                    {r.scholarship.percentOff
                      ? `${r.scholarship.percentOff}% fee waiver`
                      : `Amount off ${r.scholarship.amountOff}`}{" "}
                    · {humanize(r.scholarship.kind)}
                  </p>
                  {r.reasons.length > 0 && (
                    <ul className="mt-2 list-disc pl-5 text-xs text-ink">
                      {r.reasons.map((x: string) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  )}
                  <button
                    className="btn-primary mt-3"
                    disabled={!r.eligible || !!r.status}
                    onClick={() => apply(r.scholarship)}
                  >
                    Apply
                  </button>
                </Card>
              ))}
              {!rows.length && (
                <Card>
                  <Empty title="No scholarships available" />
                </Card>
              )}
            </div>
          )}
        </Async>
      )}
      <Modal
        open={!!rf}
        onClose={() => setRf(null)}
        title="Request refund"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setRf(null)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={reason.length < 3 || amt <= 0}
              onClick={refund}
            >
              Submit
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={`Amount (max ${rf?.paid})`}>
            <Input
              type="number"
              min={0}
              max={rf?.paid}
              value={amt}
              onChange={(e) => setAmt(+e.target.value)}
            />
          </Field>
          <Field label="Reason">
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </div>
      </Modal>
    </>
  );
}
// ---------------- Library ----------------
export function StudentLibrary() {
  const { toast } = useToast();
  const [q, setQ] = useState("");
  const books = useAsync(
    async () => (await list("/books", { q, limit: 30 })).rows,
    [q],
  );
  const loans = useAsync(
    async () => (await list("/book-loans", { limit: 50 })).rows,
    [],
  );
  const reserve = async (b: any) => {
    try {
      await post("/library/reserve", { book: b._id });
      toast("success", "Reserved. You will be notified when it is ready.");
      books.reload();
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  const renew = async (l: any) => {
    try {
      await post(`/library/loans/${l._id}/renew`);
      toast("success", "Renewed");
      loans.reload();
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  return (
    <>
      <PageHeader title="Library" />
      <div className="space-y-6">
        <Card title="My loans">
          <Async state={loans}>
            {(rows: any[]) =>
              rows.length ? (
                <Table head={["Book", "Issued", "Due", "Status", "Fine", ""]}>
                  {rows.map((l) => (
                    <tr key={l._id}>
                      <td className="td">{l.book?.title}</td>
                      <td className="td">{fmtDate(l.issuedAt)}</td>
                      <td className="td">{fmtDate(l.dueDate)}</td>
                      <td className="td">
                        <Badge
                          value={
                            l.status === "issued" &&
                            new Date(l.dueDate) < new Date()
                              ? "overdue"
                              : l.status
                          }
                        />
                      </td>
                      <td className="td">
                        {l.fine ? (
                          <>
                            {l.fine} {!l.finePaid && <Badge value="unpaid" />}
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="td text-right">
                        {l.status === "issued" && (
                          <button
                            className="btn-outline !py-1"
                            onClick={() => renew(l)}
                          >
                            Renew
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty
                  title="No loans"
                  hint="Borrow books at the library desk."
                />
              )
            }
          </Async>
        </Card>
        <Card
          title="Catalog"
          action={
            <div className="w-56">
              <SearchBox
                value={q}
                onChange={setQ}
                placeholder="Title, author, ISBN…"
              />
            </div>
          }
        >
          <Async state={books}>
            {(rows: any[]) =>
              rows.length ? (
                <Table head={["Title", "Author", "Category", "Available", ""]}>
                  {rows.map((b) => (
                    <tr key={b._id}>
                      <td className="td font-semibold">{b.title}</td>
                      <td className="td">{b.author}</td>
                      <td className="td">{b.category}</td>
                      <td className="td">
                        {b.available > 0 ? (
                          `${b.available} / ${b.copies}`
                        ) : (
                          <Badge value="unavailable" tone="red" />
                        )}
                      </td>
                      <td className="td text-right">
                        {b.available === 0 && (
                          <button
                            className="btn-outline !py-1"
                            onClick={() => reserve(b)}
                          >
                            Reserve
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty title="No books found" />
              )
            }
          </Async>
        </Card>
      </div>
    </>
  );
}
// ---------------- Hostel ----------------
export function StudentHostel() {
  const { toast } = useToast();
  const st = useAsync(
    async () => (await list("/hostel-applications", { limit: 10 })).rows,
    [],
  );
  const rooms = useAsync(
    async () => (await list("/hostel-rooms", { limit: 100 })).rows,
    [],
  );
  const [h, setH] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const hostels = [...new Set((rooms.data || []).map((r: any) => r.hostel))];
  const apply = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await post("/hostel-applications", {
        preferredHostel: h || undefined,
        reason,
      });
      toast("success", "Application submitted");
      setReason("");
      st.reload();
    } catch (x) {
      toast("error", errMsg(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <NeedProfile>
      <PageHeader title="Hostel" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Apply for a room">
          <form onSubmit={apply} className="space-y-3">
            <Field label="Preferred hostel">
              <Select value={h} onChange={(e) => setH(e.target.value)}>
                <option value="">No preference</option>
                {hostels.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </Select>
            </Field>
            <Field label="Reason">
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            <button className="btn-primary" disabled={busy}>
              {busy && <Spinner />}Submit application
            </button>
          </form>
        </Card>
        <Card title="My applications">
          <Async state={st}>
            {(rows: any[]) =>
              rows.length ? (
                <ul className="space-y-3">
                  {rows.map((a) => (
                    <li
                      key={a._id}
                      className="flex items-center justify-between text-sm"
                    >
                      <div>
                        <div className="font-semibold">
                          {a.room
                            ? `${a.room.hostel} — Room ${a.room.roomNo}`
                            : a.preferredHostel || "Any hostel"}
                        </div>
                        <div className="text-xs text-ink">
                          {fmtDate(a.createdAt)} {a.decisionNote}
                        </div>
                      </div>
                      <Badge value={a.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="No applications" />
              )
            }
          </Async>
        </Card>
      </div>
    </NeedProfile>
  );
}
// ---------------- Transport ----------------
export function StudentTransport() {
  const { toast } = useToast();
  const routes = useAsync(
    async () =>
      (await list("/transport-routes", { limit: 50, active: "true" })).rows,
    [],
  );
  const mine = useAsync(
    async () => (await list("/transport-registrations", { limit: 20 })).rows,
    [],
  );
  const [sel, setSel] = useState<any>(null);
  const [stop, setStop] = useState("");
  const reg = async () => {
    try {
      await post("/transport-registrations", { route: sel._id, stop });
      toast("success", "Registered");
      setSel(null);
      mine.reload();
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  const cancel = async (r: any) => {
    try {
      await del(`/transport-registrations/${r._id}`);
      mine.reload();
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  return (
    <NeedProfile>
      <PageHeader title="Transport" />
      <div className="space-y-6">
        <Card title="My registrations">
          <Async state={mine}>
            {(rows: any[]) =>
              rows.length ? (
                <Table head={["Route", "Stop", "Fee", ""]}>
                  {rows.map((r) => (
                    <tr key={r._id}>
                      <td className="td">{r.route?.name}</td>
                      <td className="td">{r.stop}</td>
                      <td className="td">{fmtMoney(r.route?.fee)}</td>
                      <td className="td text-right">
                        <button
                          className="btn-outline !py-1"
                          onClick={() => cancel(r)}
                        >
                          Cancel
                        </button>
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty title="Not registered for transport" />
              )
            }
          </Async>
        </Card>
        <Card title="Available routes">
          <Async state={routes}>
            {(rows: any[]) => (
              <div className="grid gap-4 md:grid-cols-2">
                {rows.map((r) => (
                  <div
                    key={r._id}
                    className="rounded-xl border border-navy-100 p-4 dark:border-navy-700"
                  >
                    <div className="font-semibold">
                      {r.name}{" "}
                      <span className="text-xs text-ink">({r.code})</span>
                    </div>
                    <div className="mt-1 text-xs text-ink">
                      {(r.stops || [])
                        .map((s: any) => `${s.name} ${s.time || ""}`)
                        .join(" → ")}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-sm">
                      <span>Fee {fmtMoney(r.fee)}</span>
                      <button
                        className="btn-primary !py-1"
                        onClick={() => {
                          setSel(r);
                          setStop(r.stops?.[0]?.name || "");
                        }}
                      >
                        Register
                      </button>
                    </div>
                  </div>
                ))}
                {!rows.length && <Empty title="No routes available" />}
              </div>
            )}
          </Async>
        </Card>
      </div>
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title={`Register for ${sel?.name}`}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setSel(null)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={reg}>
              Confirm
            </button>
          </>
        }
      >
        <Field label="Boarding stop">
          <Select value={stop} onChange={(e) => setStop(e.target.value)}>
            {(sel?.stops || []).map((s: any) => (
              <option key={s.name}>{s.name}</option>
            ))}
          </Select>
        </Field>
      </Modal>
    </NeedProfile>
  );
}
