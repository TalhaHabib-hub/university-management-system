import React, { useState } from "react";
import { Download } from "lucide-react";
import {
  get,
  list,
  post,
  patch,
  download,
  upload,
  errMsg,
  api,
  del,
} from "../lib/api";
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
  Tabs,
  Textarea,
  StatCard,
  useAsync,
  useToast,
  SearchBox,
} from "../components/ui";
import { RefSelect, ResourcePage } from "../components/ResourcePage";
import { Fees } from "./Student";
import {
  fmtDate,
  fmtDateTime,
  fmtMoney,
  humanize,
  ROLE_LABEL,
} from "../lib/util";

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
const opt = (a: string[]) => a.map((v) => ({ value: v, label: humanize(v) }));
const useAct = () => {
  const { toast } = useToast();
  return async (fn: () => Promise<any>, ok = "Done", after?: () => void) => {
    try {
      await fn();
      toast("success", ok);
      after?.();
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
};

// ---------- complaints ----------
export const Complaints = () => {
  const { user } = useAuth();
  const staff = !["student", "parent"].includes(user!.role);
  const act = useAct();
  const [sel, setSel] = useState<any>(null);
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  return (
    <>
      <ResourcePage
        resource="complaints"
        title="Complaints & Support Tickets"
        singular="Complaint"
        filters={[
          {
            name: "status",
            label: "Status",
            options: opt(["open", "in_progress", "resolved", "closed"]),
          },
        ]}
        canEdit={false}
        canDelete={false}
        columns={[
          { key: "subject", label: "Subject" },
          { key: "category", label: "Category" },
          { key: "priority", label: "Priority", type: "badge" },
          { key: "status", label: "Status", type: "badge" },
          { key: "user.name", label: "From" },
          { key: "createdAt", label: "Opened", type: "date" },
        ]}
        fields={[
          { name: "subject", label: "Subject", required: true },
          {
            name: "category",
            label: "Category",
            type: "select",
            options: opt([
              "general",
              "academic",
              "facilities",
              "hostel",
              "finance",
              "transport",
              "harassment",
            ]),
          },
          {
            name: "priority",
            label: "Priority",
            type: "select",
            options: opt(["low", "medium", "high"]),
          },
          {
            name: "description",
            label: "Description",
            type: "textarea",
            required: true,
          },
        ]}
        actions={[
          {
            label: "Open thread",
            run: (r) => {
              setSel(r);
              setText("");
              setStatus(r.status);
            },
          },
        ]}
      />
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title={sel?.subject || ""}
        wide
        footer={
          <>
            <button className="btn-ghost" onClick={() => setSel(null)}>
              Close
            </button>
            <button
              className="btn-primary"
              disabled={!text}
              onClick={() =>
                act(async () => {
                  const r = await post(`/complaints/${sel._id}/respond`, {
                    text,
                    status: staff ? status : undefined,
                  });
                  setSel(r);
                  setText("");
                }, "Reply sent")
              }
            >
              Send reply
            </button>
          </>
        }
      >
        <p className="whitespace-pre-wrap text-sm">{sel?.description}</p>
        <div className="mt-4 space-y-2">
          {(sel?.responses || []).map((r: any, i: number) => (
            <div
              key={i}
              className="rounded-lg bg-navy-50 p-3 text-sm dark:bg-navy-800"
            >
              <div className="text-xs text-ink">{fmtDateTime(r.at)}</div>
              {r.text}
            </div>
          ))}
        </div>
        {staff && (
          <div className="mt-4">
            <Field label="Set status">
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {["open", "in_progress", "resolved", "closed"].map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
        <div className="mt-3">
          <Field label="Reply">
            <Textarea value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </>
  );
};
// ---------- parent ----------
export function ParentProgress() {
  const { profile } = useAuth();
  const kids = useAsync(
    async () => (await list("/students", { limit: 20 })).rows,
    [],
  );
  const [sid, setSid] = useState("");
  const [tab, setTab] = useState("overview");
  const id = sid || kids.data?.[0]?._id;
  const att = useAsync(
    () =>
      id ? get("/attendance/summary", { student: id }) : Promise.resolve([]),
    [id],
  );
  const gpa = useAsync(
    () => (id ? get(`/students/${id}/gpa`) : Promise.resolve(null)),
    [id],
  );
  const res = useAsync(
    async () =>
      id ? (await list("/results", { student: id, limit: 50 })).rows : [],
    [id],
  );
  return (
    <>
      <PageHeader
        title="Child Progress"
        subtitle="Academic progress, attendance, fees and results"
      />
      <Async state={kids}>
        {(ks: any[]) =>
          !ks.length ? (
            <Card>
              <Empty
                title="No linked students"
                hint="Ask the admission office to link your account to your child."
              />
            </Card>
          ) : (
            <>
              <div className="mb-4 max-w-xs">
                <Field label="Student">
                  <Select value={id} onChange={(e) => setSid(e.target.value)}>
                    {ks.map((k) => (
                      <option key={k._id} value={k._id}>
                        {k.user?.name} ({k.regNo})
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Tabs
                value={tab}
                onChange={setTab}
                tabs={[
                  { id: "overview", label: "Overview" },
                  { id: "attendance", label: "Attendance" },
                  { id: "results", label: "Results" },
                  { id: "fees", label: "Fees" },
                ]}
              />
              {tab === "overview" && (
                <Async state={gpa}>
                  {(g: any) =>
                    g && (
                      <div className="grid gap-4 sm:grid-cols-3">
                        <StatCard label="CGPA" value={g.cgpa.toFixed(2)} />
                        <StatCard
                          label="Credits earned"
                          value={g.creditsEarned}
                        />
                        <StatCard
                          label="Semesters graded"
                          value={g.semesters.length}
                        />
                      </div>
                    )
                  }
                </Async>
              )}
              {tab === "attendance" && (
                <Async state={att}>
                  {(rows: any[]) =>
                    rows.length ? (
                      <div className="grid gap-4 md:grid-cols-2">
                        {rows.map((r) => (
                          <Card
                            key={r.course._id}
                            title={r.course.code}
                            action={
                              <Badge
                                value={
                                  r.belowThreshold
                                    ? "Below minimum"
                                    : "On track"
                                }
                                tone={r.belowThreshold ? "red" : "green"}
                              />
                            }
                          >
                            <div className="font-display text-3xl font-bold">
                              {r.percent}%
                            </div>
                            <div className="text-xs text-ink">
                              {r.present} present · {r.late} late · {r.absent}{" "}
                              absent
                            </div>
                          </Card>
                        ))}
                      </div>
                    ) : (
                      <Card>
                        <Empty title="No attendance recorded" />
                      </Card>
                    )
                  }
                </Async>
              )}
              {tab === "results" && (
                <Card>
                  <Async state={res}>
                    {(rows: any[]) =>
                      rows.length ? (
                        <Table head={["Exam", "Course", "Marks"]}>
                          {rows.map((r) => (
                            <tr key={r._id}>
                              <td className="td">{r.exam?.title}</td>
                              <td className="td">{r.course?.code}</td>
                              <td className="td">
                                {r.marks} / {r.exam?.totalMarks}
                              </td>
                            </tr>
                          ))}
                        </Table>
                      ) : (
                        <Empty title="No published results" />
                      )
                    }
                  </Async>
                </Card>
              )}
              {tab === "fees" && <Fees student={id} />}
            </>
          )
        }
      </Async>
    </>
  );
}
// ---------- leave ----------
export function Leave() {
  const { user } = useAuth();
  const act = useAct();
  const [n, setN] = useState(0);
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<any>({ type: "annual" });
  const [note, setNote] = useState("");
  const decidable = ["hod", "principal", "hr", "super_admin"].includes(
    user!.role,
  );
  return (
    <>
      <ResourcePage
        key={n}
        resource="leave-requests"
        title="Leave Management"
        singular="Leave Request"
        createPath="/leave-requests"
        canEdit={false}
        canDelete={false}
        filters={[
          {
            name: "status",
            label: "Status",
            options: opt(["pending", "approved", "rejected", "cancelled"]),
          },
        ]}
        columns={[
          { key: "applicant.name", label: "Applicant" },
          { key: "type", label: "Type", type: "badge" },
          { key: "startDate", label: "From", type: "date" },
          { key: "endDate", label: "To", type: "date" },
          { key: "days", label: "Days" },
          { key: "reason", label: "Reason" },
          { key: "status", label: "Status", type: "badge" },
          { key: "decisionNote", label: "Note" },
        ]}
        fields={[
          {
            name: "type",
            label: "Leave type",
            type: "select",
            options: opt([
              "annual",
              "sick",
              "casual",
              "unpaid",
              "maternity",
              "study",
            ]),
            required: true,
          },
          { name: "startDate", label: "From", type: "date", required: true },
          { name: "endDate", label: "To", type: "date", required: true },
          { name: "reason", label: "Reason", type: "textarea", required: true },
        ]}
        actions={[
          {
            label: "Approve",
            show: (r) =>
              decidable &&
              r.status === "pending" &&
              r.applicant?._id !== user!.id,
            run: (r, rf) =>
              act(
                () =>
                  post(`/leave-requests/${r._id}/decide`, { approve: true }),
                "Approved",
                rf,
              ),
          },
          {
            label: "Reject",
            danger: true,
            show: (r) =>
              decidable &&
              r.status === "pending" &&
              r.applicant?._id !== user!.id,
            confirm: "Reject this leave request?",
            run: (r, rf) =>
              act(
                () =>
                  post(`/leave-requests/${r._id}/decide`, {
                    approve: false,
                    note: "Rejected",
                  }),
                "Rejected",
                rf,
              ),
          },
          {
            label: "Cancel",
            show: (r) =>
              r.status === "pending" && r.applicant?._id === user!.id,
            run: (r, rf) =>
              act(
                () => post(`/leave-requests/${r._id}/cancel`),
                "Cancelled",
                rf,
              ),
          },
        ]}
      />
    </>
  );
}
// ---------- admissions office ----------
export function Applications() {
  const { user } = useAuth();
  const act = useAct();
  const [tab, setTab] = useState("list");
  const [status, setStatus] = useState("");
  const [prog, setProg] = useState("");
  const [q, setQ] = useState("");
  const st = useAsync(
    async () =>
      (await list("/applications", { status, program: prog, q, limit: 50 }))
        .rows,
    [status, prog, q],
  );
  const [sel, setSel] = useState<any>(null);
  const [sc, setSc] = useState<any>({});
  const [when, setWhen] = useState({ date: "", venue: "" });
  const [mp, setMp] = useState("");
  const [merit, setMerit] = useState<any>(null);
  const edit = user!.role === "admission";
  const refresh = async (id?: string) => {
    st.reload();
    if (id) setSel(await get(`/applications/${id}`));
  };
  const trans = (to: string, extra: any = {}) =>
    act(
      async () => {
        await post(`/applications/${sel._id}/transition`, { to, ...extra });
      },
      `Moved to ${humanize(to)}`,
      () => refresh(sel._id),
    );
  const NEXT: Record<string, string[]> = {
    submitted: ["under_review"],
    under_review: ["documents_verified"],
    documents_verified: [
      "test_scheduled",
      "interview_scheduled",
      "shortlisted",
    ],
    test_scheduled: ["interview_scheduled", "shortlisted"],
    interview_scheduled: ["shortlisted"],
    shortlisted: ["offered"],
  };
  return (
    <>
      <PageHeader
        title="Admissions"
        subtitle="Review applications, verify documents, schedule tests/interviews, generate merit lists and issue offers"
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "list", label: "Applications" },
          { id: "merit", label: "Merit list" },
        ]}
      />
      {tab === "list" && (
        <Card className="!p-0">
          <div className="flex flex-wrap gap-3 border-b border-navy-100 p-4 dark:border-navy-700">
            <div className="w-64">
              <SearchBox
                value={q}
                onChange={setQ}
                placeholder="Applicant name…"
              />
            </div>
            <Select
              className="!w-auto"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">Status: all</option>
              {[
                "submitted",
                "under_review",
                "documents_verified",
                "test_scheduled",
                "interview_scheduled",
                "shortlisted",
                "offered",
                "accepted",
                "enrolled",
                "rejected",
                "withdrawn",
              ].map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </Select>
            <div className="w-56">
              <RefSelect
                resource="programs"
                value={prog}
                onChange={(x) => setProg(x || "")}
                placeholder="Program: all"
              />
            </div>
          </div>
          <Async state={st}>
            {(rows: any[]) =>
              rows.length ? (
                <Table
                  head={[
                    "App no.",
                    "Applicant",
                    "Program",
                    "Prev. %",
                    "Merit",
                    "Status",
                    "",
                  ]}
                >
                  {rows.map((a) => (
                    <tr key={a._id}>
                      <td className="td">{a.appNo}</td>
                      <td className="td">
                        {a.personal?.fullName || a.applicant?.name}
                      </td>
                      <td className="td">{a.program?.name}</td>
                      <td className="td">{a.academic?.percentage ?? "—"}</td>
                      <td className="td">
                        {a.meritScore !== undefined
                          ? `${a.meritScore} (#${a.meritRank})`
                          : "—"}
                      </td>
                      <td className="td">
                        <Badge value={a.status} />
                      </td>
                      <td className="td text-right">
                        <button
                          className="btn-outline !py-1"
                          onClick={async () => {
                            setSel(await get(`/applications/${a._id}`));
                            setSc({
                              testScore: undefined,
                              interviewScore: undefined,
                            });
                          }}
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty title="No applications match" />
              )
            }
          </Async>
        </Card>
      )}
      {tab === "merit" && (
        <Card title="Generate merit list">
          <p className="mb-3 text-sm text-ink">
            Ranks verified applicants using the configured weights (academic /
            test / interview) and shortlists up to the number of seats.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-72">
              <Field label="Program">
                <RefSelect
                  resource="programs"
                  value={mp}
                  onChange={(x) => setMp(x || "")}
                />
              </Field>
            </div>
            <button
              className="btn-primary"
              disabled={!mp || !edit}
              onClick={() =>
                act(
                  async () =>
                    setMerit(
                      await post("/applications/merit-list", { program: mp }),
                    ),
                  "Merit list generated",
                  st.reload,
                )
              }
            >
              Generate & shortlist
            </button>
          </div>
          {merit && (
            <div className="mt-4">
              <p className="mb-2 text-sm">
                {merit.ranked} ranked · {merit.seats} seats ·{" "}
                {merit.shortlisted} newly shortlisted
              </p>
              <Table head={["Rank", "App no.", "Name", "Score", "Status"]}>
                {merit.list.map((m: any) => (
                  <tr key={m.id}>
                    <td className="td">{m.rank}</td>
                    <td className="td">{m.appNo}</td>
                    <td className="td">{m.name}</td>
                    <td className="td">{m.meritScore}</td>
                    <td className="td">
                      <Badge value={m.status} />
                    </td>
                  </tr>
                ))}
              </Table>
            </div>
          )}
        </Card>
      )}
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title={`${sel?.personal?.fullName || ""} — ${sel?.appNo || ""}`}
        wide
      >
        {sel && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <Badge value={sel.status} />
              <span className="text-sm">{sel.program?.name}</span>
              <span className="text-sm text-ink">
                Previous: {sel.academic?.percentage}% ·{" "}
                {sel.academic?.previousInstitution}
              </span>
            </div>
            <div>
              <div className="label">Documents</div>
              <ul className="space-y-1 text-sm">
                {sel.documents.map((d: any, i: number) => (
                  <li
                    key={i}
                    className="flex items-center justify-between rounded-lg bg-navy-50 px-3 py-2 dark:bg-navy-800"
                  >
                    <span>{d.name}</span>
                    <span className="flex items-center gap-2">
                      <Badge
                        value={d.verified ? "verified" : "pending"}
                        tone={d.verified ? "green" : "amber"}
                      />
                      {edit && (
                        <button
                          className="btn-outline !py-0.5 text-xs"
                          onClick={() =>
                            act(
                              () =>
                                post(
                                  `/applications/${sel._id}/verify-document`,
                                  { index: i, verified: !d.verified },
                                ),
                              "Updated",
                              () => refresh(sel._id),
                            )
                          }
                        >
                          {d.verified ? "Unverify" : "Verify"}
                        </button>
                      )}
                    </span>
                  </li>
                ))}
                {!sel.documents.length && (
                  <li className="text-ink">No documents</li>
                )}
              </ul>
            </div>
            {edit && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label={`Test score (${sel.testScore ?? "—"})`}>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      onChange={(e) =>
                        setSc({
                          ...sc,
                          testScore:
                            e.target.value === "" ? undefined : +e.target.value,
                        })
                      }
                    />
                  </Field>
                  <Field
                    label={`Interview score (${sel.interviewScore ?? "—"})`}
                  >
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      onChange={(e) =>
                        setSc({
                          ...sc,
                          interviewScore:
                            e.target.value === "" ? undefined : +e.target.value,
                        })
                      }
                    />
                  </Field>
                  <div className="flex items-end">
                    <button
                      className="btn-outline"
                      onClick={() =>
                        act(
                          () => post(`/applications/${sel._id}/scores`, sc),
                          "Scores saved",
                          () => refresh(sel._id),
                        )
                      }
                    >
                      Save scores
                    </button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Test / interview date">
                    <Input
                      type="datetime-local"
                      value={when.date}
                      onChange={(e) =>
                        setWhen({ ...when, date: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Venue">
                    <Input
                      value={when.venue}
                      onChange={(e) =>
                        setWhen({ ...when, venue: e.target.value })
                      }
                    />
                  </Field>
                </div>
                <div className="flex flex-wrap gap-2 border-t border-navy-100 pt-4 dark:border-navy-700">
                  {(NEXT[sel.status] || []).map((t) => (
                    <button
                      key={t}
                      className="btn-primary"
                      onClick={() =>
                        trans(
                          t,
                          ["test_scheduled", "interview_scheduled"].includes(t)
                            ? when
                            : {},
                        )
                      }
                    >
                      {t === "offered"
                        ? "Send offer letter"
                        : `Mark ${humanize(t)}`}
                    </button>
                  ))}
                  {sel.status === "accepted" && (
                    <button
                      className="btn-gold"
                      onClick={() =>
                        act(
                          () => post(`/applications/${sel._id}/enroll`),
                          "Student enrolled and registration number issued",
                          () => {
                            refresh(sel._id);
                          },
                        )
                      }
                    >
                      Enroll student
                    </button>
                  )}
                  {!["rejected", "enrolled", "withdrawn"].includes(
                    sel.status,
                  ) && (
                    <button
                      className="btn-outline !text-red-600"
                      onClick={() =>
                        trans("rejected", {
                          note: "Application not successful",
                        })
                      }
                    >
                      Reject
                    </button>
                  )}
                </div>
              </>
            )}
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold">
                History
              </summary>
              <ul className="mt-2 space-y-1 text-ink">
                {sel.history.map((h: any, i: number) => (
                  <li key={i}>
                    {fmtDateTime(h.at)} — {humanize(h.status)}{" "}
                    {h.note && `(${h.note})`}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}
      </Modal>
    </>
  );
}
// ---------- rechecks ----------
export const Rechecks = () => {
  const act = useAct();
  const { user } = useAuth();
  const [sel, setSel] = useState<any>(null);
  const [nm, setNm] = useState<number | undefined>();
  return (
    <>
      <ResourcePage
        resource="rechecks"
        title="Rechecking Applications"
        canEdit={false}
        canDelete={false}
        canCreate={false}
        filters={[
          {
            name: "status",
            label: "Status",
            options: opt(["pending", "accepted", "rejected", "completed"]),
          },
        ]}
        columns={[
          {
            key: "student",
            label: "Student",
            render: (r) => String(r.student).slice(-6),
          },
          { key: "result.marks", label: "Current marks" },
          { key: "reason", label: "Reason" },
          { key: "status", label: "Status", type: "badge" },
          { key: "newMarks", label: "New marks" },
        ]}
        actions={[
          {
            label: "Decide",
            show: (r) =>
              r.status === "pending" &&
              ["exam_controller", "super_admin"].includes(user!.role),
            run: (r) => {
              setSel(r);
              setNm(undefined);
            },
          },
        ]}
      />
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title="Decide recheck"
        footer={
          <>
            <button
              className="btn-outline !text-red-600"
              onClick={() =>
                act(
                  () => post(`/rechecks/${sel._id}/decide`, { accept: false }),
                  "Rejected",
                  () => window.location.reload(),
                )
              }
            >
              Reject
            </button>
            <button
              className="btn-primary"
              disabled={nm === undefined}
              onClick={() =>
                act(
                  () =>
                    post(`/rechecks/${sel._id}/decide`, {
                      accept: true,
                      newMarks: nm,
                    }),
                  "Marks updated; GPA recalculated",
                  () => window.location.reload(),
                )
              }
            >
              Accept with new marks
            </button>
          </>
        }
      >
        <p className="mb-3 text-sm">
          Reason: {sel?.reason}. Current marks: {sel?.result?.marks}
        </p>
        <Field label="Revised marks">
          <Input
            type="number"
            min={0}
            value={nm ?? ""}
            onChange={(e) =>
              setNm(e.target.value === "" ? undefined : +e.target.value)
            }
          />
        </Field>
      </Modal>
    </>
  );
};
// ---------- finance ----------
export function FinanceInvoices() {
  const { user } = useAuth();
  const act = useAct();
  const [n, setN] = useState(0);
  const [gen, setGen] = useState(false);
  const [g, setG] = useState<any>({});
  const [pay, setPay] = useState<any>(null);
  const [p, setP] = useState<any>({ method: "cash" });
  const canWrite = ["finance", "super_admin"].includes(user!.role);
  const [bulk, setBulk] = useState(true);
  const [tab, setTab] = useState("inv");
  return (
    <>
      <PageHeader
        title="Invoices & Payments"
        actions={
          canWrite && (
            <>
              <button
                className="btn-outline"
                onClick={() =>
                  act(
                    async () => {
                      const r = await post("/invoices/refresh-overdue");
                      return r;
                    },
                    "Overdue invoices refreshed; late fees applied",
                    () => setN(n + 1),
                  )
                }
              >
                Refresh overdue
              </button>
              <button className="btn-primary" onClick={() => setGen(true)}>
                Generate invoices
              </button>
            </>
          )
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "inv", label: "Invoices" },
          { id: "pay", label: "Payments" },
        ]}
      />
      {tab === "inv" ? (
        <ResourcePage
          key={n}
          resource="invoices"
          title="Invoices"
          filters={[
            {
              name: "status",
              label: "Status",
              options: opt([
                "unpaid",
                "partial",
                "paid",
                "overdue",
                "cancelled",
                "refunded",
              ]),
            },
          ]}
          searchPlaceholder="Invoice number…"
          columns={[
            { key: "invoiceNo", label: "Invoice" },
            { key: "student.user.name", label: "Student" },
            { key: "semester.name", label: "Semester" },
            { key: "total", label: "Total", type: "money" },
            { key: "paid", label: "Paid", type: "money" },
            { key: "dueDate", label: "Due", type: "date" },
            { key: "status", label: "Status", type: "badge" },
          ]}
          actions={
            canWrite
              ? [
                  {
                    label: "Record payment",
                    show: (r) =>
                      ["unpaid", "partial", "overdue"].includes(r.status),
                    run: (r) => {
                      setPay(r);
                      setP({
                        method: "cash",
                        amount: +(r.total - r.paid).toFixed(2),
                      });
                    },
                  },
                  {
                    label: "Cancel",
                    danger: true,
                    show: (r) => r.paid === 0 && r.status !== "cancelled",
                    confirm: "Cancel this invoice?",
                    run: (r, rf) =>
                      act(
                        () => post(`/invoices/${r._id}/cancel`),
                        "Cancelled",
                        rf,
                      ),
                  },
                ]
              : []
          }
        />
      ) : (
        <ResourcePage
          resource="payments"
          title="Payments"
          columns={[
            { key: "createdAt", label: "Date", type: "date" },
            { key: "invoice.invoiceNo", label: "Invoice" },
            { key: "student.user.name", label: "Student" },
            { key: "amount", label: "Amount", type: "money" },
            { key: "method", label: "Method", type: "badge" },
            { key: "reference", label: "Reference" },
            { key: "status", label: "Status", type: "badge" },
          ]}
        />
      )}
      <Modal
        open={gen}
        onClose={() => setGen(false)}
        title="Generate invoices"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setGen(false)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={!g.semester || (!bulk && !g.student)}
              onClick={() =>
                act(
                  async () => {
                    const r = bulk
                      ? await post("/invoices/generate-bulk", {
                          semester: g.semester,
                          program: g.program,
                        })
                      : await post("/invoices/generate", {
                          student: g.student,
                          semester: g.semester,
                        });
                    if (bulk)
                      window.alert(
                        `Created ${r.created}, skipped ${r.skipped}${r.errors?.[0] ? "\nExample: " + r.errors[0].message : ""}`,
                      );
                  },
                  "Invoices generated",
                  () => {
                    setGen(false);
                    setN(n + 1);
                  },
                )
              }
            >
              Generate
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Mode">
            <Select
              value={bulk ? "b" : "s"}
              onChange={(e) => setBulk(e.target.value === "b")}
            >
              <option value="b">
                All active students (optionally one program)
              </option>
              <option value="s">Single student</option>
            </Select>
          </Field>
          <Field label="Semester *">
            <RefSelect
              resource="semesters"
              value={g.semester}
              onChange={(x) => setG({ ...g, semester: x })}
            />
          </Field>
          {bulk ? (
            <Field label="Program (optional)">
              <RefSelect
                resource="programs"
                value={g.program}
                onChange={(x) => setG({ ...g, program: x })}
              />
            </Field>
          ) : (
            <Field label="Student *">
              <RefSelect
                resource="students"
                value={g.student}
                onChange={(x) => setG({ ...g, student: x })}
              />
            </Field>
          )}
          <p className="text-xs text-ink">
            Fee structure is chosen by program and semester number; awarded
            scholarships are applied as discounts. Existing invoices are
            skipped.
          </p>
        </div>
      </Modal>
      <Modal
        open={!!pay}
        onClose={() => setPay(null)}
        title={`Record payment — ${pay?.invoiceNo}`}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setPay(null)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              onClick={() =>
                act(
                  () =>
                    post("/payments", {
                      invoice: pay._id,
                      amount: p.amount,
                      method: p.method,
                      reference: p.reference,
                    }),
                  "Payment recorded",
                  () => {
                    setPay(null);
                    setN(n + 1);
                  },
                )
              }
            >
              Record
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm">
            Outstanding: <b>{fmtMoney(pay ? pay.total - pay.paid : 0)}</b>
          </p>
          <Field label="Amount">
            <Input
              type="number"
              min={0.01}
              step="0.01"
              value={p.amount ?? ""}
              onChange={(e) => setP({ ...p, amount: +e.target.value })}
            />
          </Field>
          <Field label="Method">
            <Select
              value={p.method}
              onChange={(e) => setP({ ...p, method: e.target.value })}
            >
              {["cash", "bank", "card", "online"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
          </Field>
          <Field label="Reference">
            <Input
              value={p.reference || ""}
              onChange={(e) => setP({ ...p, reference: e.target.value })}
            />
          </Field>
        </div>
      </Modal>
    </>
  );
}
export const Refunds = () => {
  const act = useAct();
  const { user } = useAuth();
  const w = ["finance", "super_admin"].includes(user!.role);
  return (
    <ResourcePage
      resource="refunds"
      title="Refund Requests"
      filters={[
        {
          name: "status",
          label: "Status",
          options: opt(["pending", "processed", "rejected"]),
        },
      ]}
      columns={[
        { key: "student.user.name", label: "Student" },
        { key: "invoice.invoiceNo", label: "Invoice" },
        { key: "amount", label: "Amount", type: "money" },
        { key: "reason", label: "Reason" },
        { key: "status", label: "Status", type: "badge" },
      ]}
      actions={
        w
          ? [
              {
                label: "Approve",
                show: (r) => r.status === "pending",
                run: (r, rf) =>
                  act(
                    () => post(`/refunds/${r._id}/decide`, { approve: true }),
                    "Refund processed",
                    rf,
                  ),
              },
              {
                label: "Reject",
                danger: true,
                show: (r) => r.status === "pending",
                confirm: "Reject this refund request?",
                run: (r, rf) =>
                  act(
                    () =>
                      post(`/refunds/${r._id}/decide`, {
                        approve: false,
                        note: "Rejected",
                      }),
                    "Rejected",
                    rf,
                  ),
              },
            ]
          : []
      }
    />
  );
};
export function ScholarshipsAdmin() {
  const { user } = useAuth();
  const act = useAct();
  const [n, setN] = useState(0);
  const [aw, setAw] = useState<any>(null);
  const [stu, setStu] = useState("");
  const w = ["finance", "super_admin"].includes(user!.role);
  return (
    <>
      <ResourcePage
        key={n}
        resource="scholarships"
        title="Scholarships & Financial Aid"
        singular="Scholarship"
        filters={[
          {
            name: "kind",
            label: "Kind",
            options: opt(["merit", "need", "sports", "other"]),
          },
        ]}
        columns={[
          { key: "name", label: "Name" },
          { key: "kind", label: "Kind", type: "badge" },
          { key: "percentOff", label: "% off" },
          { key: "amountOff", label: "Amount off" },
          { key: "minCgpa", label: "Min CGPA" },
          { key: "maxIncome", label: "Max income" },
          {
            key: "awards",
            label: "Applications",
            render: (r) =>
              `${(r.awards || []).filter((a: any) => a.status === "applied").length} pending / ${(r.awards || []).filter((a: any) => a.status === "awarded").length} awarded`,
          },
        ]}
        fields={[
          { name: "name", label: "Name", required: true },
          {
            name: "kind",
            label: "Kind",
            type: "select",
            options: opt(["merit", "need", "sports", "other"]),
          },
          {
            name: "percentOff",
            label: "Percent off fees",
            type: "number",
            min: 0,
            max: 100,
          },
          {
            name: "amountOff",
            label: "Fixed amount off",
            type: "number",
            min: 0,
          },
          { name: "minCgpa", label: "Minimum CGPA", type: "number", min: 0 },
          {
            name: "maxIncome",
            label: "Maximum family income",
            type: "number",
            min: 0,
          },
          { name: "active", label: "Active", type: "checkbox" },
        ]}
        actions={
          w ? [{ label: "Applications / awards", run: (r) => setAw(r) }] : []
        }
      />
      <Modal
        open={!!aw}
        onClose={() => setAw(null)}
        title={`${aw?.name} — applications`}
        wide
      >
        {aw && (
          <div className="space-y-4">
            {(aw.awards || []).length ? (
              <Table head={["Student", "Status", ""]}>
                {aw.awards.map((a: any) => (
                  <tr key={a._id}>
                    <td className="td">
                      {a.student?.user?.name} ({a.student?.regNo})
                    </td>
                    <td className="td">
                      <Badge value={a.status} />
                    </td>
                    <td className="td text-right whitespace-nowrap">
                      {a.status === "applied" && (
                        <>
                          <button
                            className="btn-primary !py-1"
                            onClick={() =>
                              act(
                                () =>
                                  post(
                                    `/scholarships/${aw._id}/awards/${a._id}/decide`,
                                    { status: "awarded" },
                                  ),
                                "Awarded",
                                async () => {
                                  setN(n + 1);
                                  setAw(null);
                                },
                              )
                            }
                          >
                            Award
                          </button>{" "}
                          <button
                            className="btn-outline !py-1"
                            onClick={() =>
                              act(
                                () =>
                                  post(
                                    `/scholarships/${aw._id}/awards/${a._id}/decide`,
                                    { status: "rejected" },
                                  ),
                                "Rejected",
                                () => {
                                  setN(n + 1);
                                  setAw(null);
                                },
                              )
                            }
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {a.status === "awarded" && (
                        <button
                          className="btn-outline !py-1 !text-red-600"
                          onClick={() =>
                            act(
                              () =>
                                post(
                                  `/scholarships/${aw._id}/awards/${a._id}/decide`,
                                  { status: "revoked" },
                                ),
                              "Revoked",
                              () => {
                                setN(n + 1);
                                setAw(null);
                              },
                            )
                          }
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty title="No applications yet" />
            )}
            <div className="flex items-end gap-2 border-t border-navy-100 pt-4 dark:border-navy-700">
              <div className="flex-1">
                <Field label="Award directly to a student">
                  <RefSelect
                    resource="students"
                    value={stu}
                    onChange={(x) => setStu(x || "")}
                  />
                </Field>
              </div>
              <button
                className="btn-gold"
                disabled={!stu}
                onClick={() =>
                  act(
                    () =>
                      post(`/scholarships/${aw._id}/award`, { student: stu }),
                    "Awarded",
                    () => {
                      setN(n + 1);
                      setAw(null);
                    },
                  )
                }
              >
                Award
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
export function PayrollPage() {
  const { user } = useAuth();
  const act = useAct();
  const [n, setN] = useState(0);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  return (
    <>
      <PageHeader
        title="Payroll"
        subtitle="Net = base + allowances − deductions − unpaid-leave deduction (base ÷ 30 per approved unpaid day)"
        actions={
          ["hr", "super_admin"].includes(user!.role) && (
            <div className="flex items-end gap-2">
              <Input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                aria-label="Payroll month"
              />
              <button
                className="btn-primary"
                onClick={() =>
                  act(
                    async () => {
                      const r = await post("/payroll/generate", { month });
                      window.alert(
                        `Created ${r.created}, already existed ${r.skipped}`,
                      );
                    },
                    "Payroll generated",
                    () => setN(n + 1),
                  )
                }
              >
                Generate
              </button>
            </div>
          )
        }
      />
      <ResourcePage
        key={n}
        resource="payroll"
        title="Payroll records"
        columns={[
          { key: "month", label: "Month" },
          { key: "employee.name", label: "Employee" },
          { key: "base", label: "Base", type: "money" },
          { key: "allowances", label: "Allowances", type: "money" },
          { key: "deductions", label: "Deductions", type: "money" },
          { key: "unpaidLeaveDeduction", label: "Unpaid leave", type: "money" },
          { key: "net", label: "Net", type: "money" },
          { key: "status", label: "Status", type: "badge" },
        ]}
        canEdit={false}
        canDelete={false}
        actions={[
          {
            label: "Approve",
            show: (r) =>
              r.status === "draft" &&
              ["hr", "super_admin"].includes(user!.role),
            run: (r, rf) =>
              act(() => post(`/payroll/${r._id}/approve`), "Approved", rf),
          },
          {
            label: "Mark paid",
            show: (r) =>
              r.status !== "paid" &&
              ["finance", "super_admin"].includes(user!.role),
            run: (r, rf) =>
              act(() => post(`/payroll/${r._id}/pay`), "Marked paid", rf),
          },
        ]}
      />
    </>
  );
}
export function Recruitment() {
  const act = useAct();
  const [n, setN] = useState(0);
  const [sel, setSel] = useState<any>(null);
  const [c, setC] = useState<any>({});
  const reopen = async (id: string) => {
    const r = await list("/job-postings", { limit: 100 });
    setSel(r.rows.find((x: any) => x._id === id));
    setN((k) => k + 1);
  };
  return (
    <>
      <ResourcePage
        key={n}
        resource="job-postings"
        title="Recruitment"
        singular="Job Posting"
        filters={[
          {
            name: "status",
            label: "Status",
            options: opt(["open", "closed", "draft"]),
          },
        ]}
        columns={[
          { key: "title", label: "Position" },
          { key: "department.name", label: "Department" },
          { key: "openings", label: "Openings" },
          { key: "deadline", label: "Deadline", type: "date" },
          { key: "status", label: "Status", type: "badge" },
          { key: "candidates", label: "Candidates" },
        ]}
        fields={[
          { name: "title", label: "Title", required: true },
          {
            name: "department",
            label: "Department",
            type: "ref",
            ref: "departments",
          },
          { name: "openings", label: "Openings", type: "number", min: 1 },
          { name: "deadline", label: "Deadline", type: "date" },
          {
            name: "status",
            label: "Status",
            type: "select",
            options: opt(["open", "closed", "draft"]),
          },
          { name: "description", label: "Description", type: "textarea" },
        ]}
        actions={[
          {
            label: "Candidates",
            run: (r) => {
              setSel(r);
              setC({});
            },
          },
        ]}
      />
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title={`Candidates — ${sel?.title}`}
        wide
      >
        {sel && (
          <div className="space-y-4">
            {sel.candidates?.length ? (
              <Table head={["Name", "Email", "Stage"]}>
                {sel.candidates.map((x: any) => (
                  <tr key={x._id}>
                    <td className="td">{x.name}</td>
                    <td className="td">{x.email}</td>
                    <td className="td">
                      <Select
                        value={x.stage}
                        onChange={(e) =>
                          act(
                            () =>
                              post(
                                `/job-postings/${sel._id}/candidates/${x._id}/stage`,
                                { stage: e.target.value },
                              ),
                            "Updated",
                            () => reopen(sel._id),
                          )
                        }
                      >
                        {[
                          "applied",
                          "shortlisted",
                          "interview",
                          "offered",
                          "hired",
                          "rejected",
                        ].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </Select>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty title="No candidates yet" />
            )}
            <div className="grid gap-3 border-t border-navy-100 pt-4 sm:grid-cols-4 dark:border-navy-700">
              <Field label="Name">
                <Input
                  value={c.name || ""}
                  onChange={(e) => setC({ ...c, name: e.target.value })}
                />
              </Field>
              <Field label="Email">
                <Input
                  type="email"
                  value={c.email || ""}
                  onChange={(e) => setC({ ...c, email: e.target.value })}
                />
              </Field>
              <Field label="Phone">
                <Input
                  value={c.phone || ""}
                  onChange={(e) => setC({ ...c, phone: e.target.value })}
                />
              </Field>
              <div className="flex items-end">
                <button
                  className="btn-primary"
                  disabled={!c.name}
                  onClick={() =>
                    act(
                      () => post(`/job-postings/${sel._id}/candidates`, c),
                      "Candidate added",
                      () => {
                        setC({});
                        reopen(sel._id);
                      },
                    )
                  }
                >
                  Add candidate
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
// ---------- library desk ----------
export function LibraryLoans() {
  const act = useAct();
  const [n, setN] = useState(0);
  const [tab, setTab] = useState("issue");
  const [book, setBook] = useState("");
  const [mq, setMq] = useState("");
  const [member, setMember] = useState("");
  const members = useAsync(
    async () => (mq.length > 1 ? await get("/library/members", { q: mq }) : []),
    [mq],
  );
  const od = useAsync(() => get("/library/overdue"), [n]);
  return (
    <>
      <PageHeader title="Issue & Return" />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "issue", label: "Issue a book" },
          { id: "loans", label: "All loans" },
          { id: "overdue", label: "Overdue" },
        ]}
      />
      {tab === "issue" && (
        <Card>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Book">
              <RefSelect
                resource="books"
                value={book}
                onChange={(x) => setBook(x || "")}
                label={(b: any) => `${b.title} (${b.available} available)`}
              />
            </Field>
            <div>
              <Field label="Find member (name or email)">
                <Input
                  value={mq}
                  onChange={(e) => setMq(e.target.value)}
                  placeholder="Type 2+ letters"
                />
              </Field>
            </div>
            <Field label="Member">
              <Select
                value={member}
                onChange={(e) => setMember(e.target.value)}
              >
                <option value="">Select…</option>
                {(members.data || []).map((u: any) => (
                  <option key={u._id} value={u._id}>
                    {u.name} · {ROLE_LABEL[u.role]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <button
            className="btn-primary mt-4"
            disabled={!book || !member}
            onClick={() =>
              act(
                () => post("/library/issue", { book, user: member }),
                "Book issued",
                () => {
                  setN(n + 1);
                  setBook("");
                },
              )
            }
          >
            Issue book
          </button>
        </Card>
      )}
      {tab === "loans" && (
        <ResourcePage
          key={n}
          resource="book-loans"
          title="Loans"
          filters={[
            {
              name: "status",
              label: "Status",
              options: opt(["issued", "returned", "lost"]),
            },
          ]}
          columns={[
            { key: "book.title", label: "Book" },
            { key: "user.name", label: "Member" },
            { key: "issuedAt", label: "Issued", type: "date" },
            { key: "dueDate", label: "Due", type: "date" },
            { key: "returnedAt", label: "Returned", type: "date" },
            { key: "fine", label: "Fine" },
            { key: "status", label: "Status", type: "badge" },
          ]}
          actions={[
            {
              label: "Return",
              show: (r) => r.status === "issued",
              run: async (r, rf) =>
                act(
                  async () => {
                    const x = await post(`/library/loans/${r._id}/return`);
                    if (x.fine) window.alert(`Late return: fine ${x.fine}`);
                  },
                  "Returned",
                  rf,
                ),
            },
            {
              label: "Pay fine",
              show: (r) => r.fine > 0 && !r.finePaid,
              run: (r, rf) =>
                act(
                  () => post(`/library/loans/${r._id}/pay-fine`),
                  "Fine paid",
                  rf,
                ),
            },
          ]}
        />
      )}
      {tab === "overdue" && (
        <Card>
          <Async state={od}>
            {(rows: any[]) =>
              rows.length ? (
                <Table
                  head={[
                    "Book",
                    "Member",
                    "Due",
                    "Days overdue",
                    "Accrued fine",
                  ]}
                >
                  {rows.map((l) => (
                    <tr key={l._id}>
                      <td className="td">{l.book?.title}</td>
                      <td className="td">{l.user?.name}</td>
                      <td className="td">{fmtDate(l.dueDate)}</td>
                      <td className="td">{l.daysOverdue}</td>
                      <td className="td">{l.accruedFine}</td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Empty title="No overdue books" />
              )
            }
          </Async>
        </Card>
      )}
    </>
  );
}
// ---------- hostel ----------
export const HostelApplications = () => {
  const act = useAct();
  const [sel, setSel] = useState<any>(null);
  const [room, setRoom] = useState("");
  return (
    <>
      <ResourcePage
        resource="hostel-applications"
        title="Hostel Applications"
        filters={[
          {
            name: "status",
            label: "Status",
            options: opt(["pending", "allocated", "rejected", "vacated"]),
          },
        ]}
        columns={[
          { key: "student.user.name", label: "Student" },
          { key: "student.gender", label: "Gender" },
          { key: "preferredHostel", label: "Preference" },
          { key: "reason", label: "Reason" },
          {
            key: "room",
            label: "Room",
            render: (r) => (r.room ? `${r.room.hostel} ${r.room.roomNo}` : "—"),
          },
          { key: "status", label: "Status", type: "badge" },
        ]}
        actions={[
          {
            label: "Allocate",
            show: (r) => r.status === "pending",
            run: (r) => {
              setSel(r);
              setRoom("");
            },
          },
          {
            label: "Reject",
            danger: true,
            show: (r) => r.status === "pending",
            confirm: "Reject this application?",
            run: (r, rf) =>
              act(
                () =>
                  post(`/hostel-applications/${r._id}/reject`, {
                    note: "Rejected",
                  }),
                "Rejected",
                rf,
              ),
          },
          {
            label: "Vacate",
            show: (r) => r.status === "allocated",
            confirm: "Mark the student as vacated?",
            run: (r, rf) =>
              act(
                () => post(`/hostel-applications/${r._id}/vacate`),
                "Vacated",
                rf,
              ),
          },
        ]}
      />
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title="Allocate room"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setSel(null)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              onClick={() =>
                act(
                  () =>
                    post(`/hostel-applications/${sel._id}/allocate`, {
                      room: room || undefined,
                    }),
                  "Room allocated",
                  () => {
                    setSel(null);
                    window.location.reload();
                  },
                )
              }
            >
              Allocate
            </button>
          </>
        }
      >
        <Field
          label="Room (leave empty to auto-pick the first suitable room)"
          hint="Gender restrictions and capacity are checked automatically."
        >
          <RefSelect
            resource="hostel-rooms"
            value={room}
            onChange={(x) => setRoom(x || "")}
            label={(o: any) =>
              `${o.hostel} ${o.roomNo} (${o.occupied}/${o.capacity}, ${o.gender})`
            }
          />
        </Field>
      </Modal>
    </>
  );
};
// ---------- approvals ----------
export const Approvals = () => {
  const { user } = useAuth();
  const act = useAct();
  const [sel, setSel] = useState<any>(null);
  const [note, setNote] = useState("");
  const dec = (approve: boolean) =>
    act(
      () => post(`/approval-requests/${sel._id}/decide`, { approve, note }),
      approve ? "Approved" : "Rejected",
      () => {
        setSel(null);
        window.location.reload();
      },
    );
  return (
    <>
      <ResourcePage
        resource="approval-requests"
        title="Approval Requests"
        subtitle="Important administrative requests awaiting the Vice Chancellor's decision"
        canEdit={false}
        canDelete={false}
        filters={[
          {
            name: "status",
            label: "Status",
            options: opt(["pending", "approved", "rejected"]),
          },
        ]}
        columns={[
          { key: "title", label: "Request" },
          { key: "kind", label: "Kind", type: "badge" },
          { key: "requestedBy.name", label: "Requested by" },
          { key: "amount", label: "Amount", type: "money" },
          { key: "status", label: "Status", type: "badge" },
          { key: "decisionNote", label: "Decision note" },
        ]}
        fields={[
          { name: "title", label: "Title", required: true },
          {
            name: "kind",
            label: "Kind",
            type: "select",
            options: opt(["general", "budget", "hiring", "policy", "event"]),
          },
          { name: "amount", label: "Amount (if any)", type: "number", min: 0 },
          { name: "description", label: "Justification", type: "textarea" },
        ]}
        actions={
          user!.role === "principal"
            ? [
                {
                  label: "Decide",
                  show: (r) => r.status === "pending",
                  run: (r) => {
                    setSel(r);
                    setNote("");
                  },
                },
              ]
            : []
        }
      />
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title={sel?.title || ""}
        footer={
          <>
            <button
              className="btn-outline !text-red-600"
              onClick={() => dec(false)}
            >
              Reject
            </button>
            <button className="btn-primary" onClick={() => dec(true)}>
              Approve
            </button>
          </>
        }
      >
        <p className="mb-3 text-sm">{sel?.description}</p>
        {sel?.amount ? (
          <p className="mb-3 text-sm">
            Amount: <b>{fmtMoney(sel.amount)}</b>
          </p>
        ) : null}
        <Field label="Decision note">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Modal>
    </>
  );
};
// ---------- reports ----------
const REPORT_INFO: Record<string, string> = {
  "student-enrollment": "Student enrollment by program",
  "admission-statistics": "Admission statistics",
  "department-performance": "Department academic performance",
  attendance: "Attendance report",
  "exam-results": "Examination results",
  financial: "Financial summary",
  "fee-defaulters": "Fee defaulters",
  "teacher-workload": "Teacher workload",
  "library-activity": "Library activity",
  "hostel-occupancy": "Hostel occupancy",
};
export function Reports() {
  const { toast } = useToast();
  const types = useAsync(() => get("/reports"), []);
  const [t, setT] = useState("");
  const rep = useAsync(
    () => (t ? get(`/reports/${t}`) : Promise.resolve(null)),
    [t],
  );
  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        subtitle="View online or download as PDF / Excel"
      />
      <Async state={types}>
        {(ts: string[]) => (
          <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {ts.map((x) => (
              <button
                key={x}
                onClick={() => setT(x)}
                className={`card p-4 text-left text-sm font-semibold transition hover:border-gold ${t === x ? "ring-2 ring-gold" : ""}`}
              >
                {REPORT_INFO[x] || humanize(x)}
              </button>
            ))}
          </div>
        )}
      </Async>
      {t && (
        <Card
          title={REPORT_INFO[t]}
          action={
            <div className="flex gap-2">
              <button
                className="btn-outline"
                onClick={() =>
                  download(`/reports/${t}`, `${t}.pdf`, {
                    format: "pdf",
                  }).catch((e) => toast("error", errMsg(e)))
                }
              >
                <Download className="h-4 w-4" />
                PDF
              </button>
              <button
                className="btn-outline"
                onClick={() =>
                  download(`/reports/${t}`, `${t}.xlsx`, {
                    format: "xlsx",
                  }).catch((e) => toast("error", errMsg(e)))
                }
              >
                <Download className="h-4 w-4" />
                Excel
              </button>
            </div>
          }
        >
          <Async state={rep}>
            {(r: any) =>
              r && (
                <>
                  {r.summary && (
                    <div className="mb-4 flex flex-wrap gap-4 text-sm">
                      {Object.entries(r.summary).map(([k, v]) => (
                        <span key={k}>
                          <b>{humanize(k)}:</b> {String(v)}
                        </span>
                      ))}
                    </div>
                  )}
                  {r.rows.length ? (
                    <Table head={r.columns.map((c: any) => c.label)}>
                      {r.rows.map((row: any, i: number) => (
                        <tr key={i}>
                          {r.columns.map((c: any) => (
                            <td key={c.key} className="td">
                              {String(row[c.key] ?? "")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <Empty title="No data for this report yet" />
                  )}
                </>
              )
            }
          </Async>
        </Card>
      )}
    </>
  );
}
// ---------- messages / notifications / documents ----------
export function Messages() {
  const act = useAct();
  const [box, setBox] = useState("inbox");
  const [n, setN] = useState(0);
  const st = useAsync(
    async () =>
      (await get("/messages", {
        box: box === "sent" ? "sent" : undefined,
      })) as any[],
    [box, n],
  );
  const [open, setOpen] = useState(false);
  const [m, setM] = useState<any>({});
  const [q, setQ] = useState("");
  const cs = useAsync(() => get("/messages/contacts", { q }), [q]);
  const [sel, setSel] = useState<any>(null);
  const view = async (x: any) => {
    setSel(x);
    if (box === "inbox" && !x.read) {
      await patch(`/messages/${x._id}/read`).catch(() => 0);
      setN((k) => k + 1);
    }
  };
  return (
    <>
      <PageHeader
        title="Messages"
        subtitle="Communicate with students, teachers and staff"
        actions={
          <button
            className="btn-primary"
            onClick={() => {
              setM({});
              setOpen(true);
            }}
          >
            New message
          </button>
        }
      />
      <Tabs
        value={box}
        onChange={setBox}
        tabs={[
          { id: "inbox", label: "Inbox" },
          { id: "sent", label: "Sent" },
        ]}
      />
      <Card className="!p-0">
        <Async state={st}>
          {(rows: any[]) =>
            rows.length ? (
              <ul className="divide-y divide-navy-100 dark:divide-navy-700">
                {rows.map((x) => (
                  <li key={x._id}>
                    <button
                      className={`flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-navy-50 dark:hover:bg-navy-800 ${box === "inbox" && !x.read ? "font-semibold" : ""}`}
                      onClick={() => view(x)}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm">
                          {box === "inbox" ? x.from?.name : x.to?.name} —{" "}
                          {x.subject || "(no subject)"}
                        </div>
                        <div className="truncate text-xs text-ink">
                          {x.body}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs text-ink">
                        {fmtDateTime(x.createdAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                title={
                  box === "inbox" ? "Your inbox is empty" : "No sent messages"
                }
              />
            )
          }
        </Async>
      </Card>
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title={sel?.subject || "(no subject)"}
        footer={
          box === "inbox" && (
            <button
              className="btn-primary"
              onClick={() => {
                setM({
                  to: sel.from._id,
                  subject: "Re: " + (sel.subject || ""),
                });
                setSel(null);
                setOpen(true);
              }}
            >
              Reply
            </button>
          )
        }
      >
        <div className="mb-2 text-xs text-ink">
          {box === "inbox" ? `From ${sel?.from?.name}` : `To ${sel?.to?.name}`}{" "}
          · {fmtDateTime(sel?.createdAt)}
        </div>
        <p className="whitespace-pre-wrap text-sm">{sel?.body}</p>
      </Modal>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New message"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={!m.to || !m.body}
              onClick={() =>
                act(
                  () => post("/messages", m),
                  "Message sent",
                  () => {
                    setOpen(false);
                    setN((k) => k + 1);
                  },
                )
              }
            >
              Send
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Find recipient">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Type a name"
            />
          </Field>
          <Field label="To *">
            <Select
              value={m.to || ""}
              onChange={(e) => setM({ ...m, to: e.target.value })}
            >
              <option value="">Select…</option>
              {m.to && !(cs.data || []).some((c: any) => c._id === m.to) && (
                <option value={m.to}>(reply recipient)</option>
              )}
              {(cs.data || []).map((c: any) => (
                <option key={c._id} value={c._id}>
                  {c.name} · {ROLE_LABEL[c.role]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Subject">
            <Input
              value={m.subject || ""}
              onChange={(e) => setM({ ...m, subject: e.target.value })}
            />
          </Field>
          <Field label="Message *">
            <Textarea
              value={m.body || ""}
              onChange={(e) => setM({ ...m, body: e.target.value })}
            />
          </Field>
        </div>
      </Modal>
    </>
  );
}
export function NotificationsPage() {
  const act = useAct();
  const [n, setN] = useState(0);
  const st = useAsync(
    async () =>
      (await api.get("/notifications", { params: { limit: 100 } })).data
        .data as any[],
    [n],
  );
  return (
    <>
      <PageHeader
        title="Notifications"
        actions={
          <button
            className="btn-outline"
            onClick={() =>
              act(
                () => post("/notifications/read-all"),
                "All marked as read",
                () => setN(n + 1),
              )
            }
          >
            Mark all read
          </button>
        }
      />
      <Card className="!p-0">
        <Async state={st}>
          {(rows: any[]) =>
            rows.length ? (
              <ul className="divide-y divide-navy-100 dark:divide-navy-700">
                {rows.map((x) => (
                  <li
                    key={x._id}
                    className={`px-5 py-3 ${x.read ? "" : "bg-gold/10"}`}
                  >
                    <div className="flex justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold">{x.title}</div>
                        {x.body && (
                          <div className="text-sm text-ink dark:text-navy-300">
                            {x.body}
                          </div>
                        )}
                      </div>
                      <span className="shrink-0 text-xs text-ink">
                        {fmtDateTime(x.createdAt)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="No notifications yet" />
            )
          }
        </Async>
      </Card>
    </>
  );
}
export function Documents() {
  const { toast } = useToast();
  const [n, setN] = useState(0);
  const st = useAsync(() => get("/documents"), [n]);
  const [busy, setBusy] = useState(false);
  const [vis, setVis] = useState("private");
  const up = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      await upload(f, { visibility: vis });
      toast("success", "Uploaded");
      setN(n + 1);
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader
        title="Documents"
        subtitle="PDF, PNG, JPG and DOCX up to 5 MB. Files are validated on upload."
        actions={
          <div className="flex items-center gap-2">
            <Select
              className="!w-auto"
              value={vis}
              onChange={(e) => setVis(e.target.value)}
              aria-label="Visibility"
            >
              <option value="private">Private</option>
              <option value="staff">Staff</option>
              <option value="public">Public</option>
            </Select>
            <label className="btn-primary cursor-pointer">
              {busy ? <Spinner /> : null}Upload
              <input
                type="file"
                className="hidden"
                accept=".pdf,.png,.jpg,.jpeg,.docx"
                onChange={(e) => {
                  up(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        }
      />
      <Card className="!p-0">
        <Async state={st}>
          {(rows: any[]) =>
            rows.length ? (
              <Table
                head={["Name", "Type", "Size", "Visibility", "Uploaded", ""]}
              >
                {rows.map((d) => (
                  <tr key={d._id}>
                    <td className="td">{d.name}</td>
                    <td className="td">{d.mime}</td>
                    <td className="td">
                      {Math.round((d.size || 0) / 1024)} KB
                    </td>
                    <td className="td">
                      <Badge value={d.visibility} tone="blue" />
                    </td>
                    <td className="td">{fmtDate(d.createdAt)}</td>
                    <td className="td text-right whitespace-nowrap">
                      <button
                        className="btn-outline !py-1"
                        onClick={() =>
                          download(
                            `/files/${d._id}/download`,
                            d.originalName || d.name,
                          ).catch((e) => toast("error", errMsg(e)))
                        }
                      >
                        Download
                      </button>{" "}
                      <button
                        className="btn-ghost !py-1 !text-red-600"
                        onClick={async () => {
                          try {
                            await del(`/documents/${d._id}`);
                            setN(n + 1);
                          } catch (e) {
                            toast("error", errMsg(e));
                          }
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty title="No documents" />
            )
          }
        </Async>
      </Card>
    </>
  );
}
// ---------- settings & profile ----------
export function SettingsPage() {
  const { toast } = useToast();
  const pol = useAsync(() => get("/policy"), []);
  const [txt, setTxt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const cur = txt ?? (pol.data ? JSON.stringify(pol.data, null, 2) : "");
  const save = async () => {
    setSaving(true);
    try {
      const value = JSON.parse(cur);
      const ex = (await list("/settings", { q: "policy" })).rows.find(
        (s: any) => s.key === "policy",
      );
      if (ex) await patch(`/settings/${ex._id}`, { value });
      else await post("/settings", { key: "policy", value });
      toast(
        "success",
        "Policy saved. It is applied after the next policy lookup (restart the API to refresh cached values on other instances).",
      );
      pol.reload();
      setTxt(null);
    } catch (e: any) {
      toast(
        "error",
        e instanceof SyntaxError ? "Invalid JSON: " + e.message : errMsg(e),
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <PageHeader
        title="System Settings"
        subtitle="University policy (grading, attendance, fees, library, admissions…). Branding, SMTP, payment and storage credentials are configured via environment variables — see docs/CONFIGURATION.md."
      />
      <Card
        title="University policy (JSON)"
        action={
          <button
            className="btn-primary"
            disabled={saving || txt === null}
            onClick={save}
          >
            {saving && <Spinner />}Save policy
          </button>
        }
      >
        <Async state={pol}>
          {() => (
            <textarea
              aria-label="Policy JSON"
              spellCheck={false}
              className="input h-96 font-mono text-xs"
              value={cur}
              onChange={(e) => setTxt(e.target.value)}
            />
          )}
        </Async>
        <p className="mt-2 text-xs text-ink">
          Only the keys you include override the defaults. Grade bands must be
          listed highest-first with a final band of min 0.
        </p>
      </Card>
      <div className="mt-6">
        <ResourcePage
          resource="settings"
          title="All settings"
          columns={[
            { key: "key", label: "Key" },
            { key: "updatedAt", label: "Updated", type: "date" },
          ]}
          canCreate={false}
          canEdit={false}
        />
      </div>
    </>
  );
}
export function Profile() {
  const { user, theme, setTheme, reloadMe } = useAuth();
  const { toast } = useToast();
  const [v, setV] = useState({ name: user!.name, phone: user!.phone || "" });
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const [busy, setBusy] = useState(false);
  return (
    <>
      <PageHeader title="My Profile" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Details">
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await patch("/auth/me", v);
                await reloadMe();
                toast("success", "Profile updated");
              } catch (x) {
                toast("error", errMsg(x));
              }
            }}
          >
            <Field label="Email">
              <Input value={user!.email} disabled />
            </Field>
            <Field label="Role">
              <Input value={ROLE_LABEL[user!.role]} disabled />
            </Field>
            <Field label="Name">
              <Input
                required
                value={v.name}
                onChange={(e) => setV({ ...v, name: e.target.value })}
              />
            </Field>
            <Field label="Phone">
              <Input
                value={v.phone}
                onChange={(e) => setV({ ...v, phone: e.target.value })}
              />
            </Field>
            <Field label="Theme">
              <Select
                value={theme}
                onChange={(e) => setTheme(e.target.value as any)}
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </Select>
            </Field>
            <button className="btn-primary">Save</button>
          </form>
        </Card>
        <Card title="Change password">
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await post("/auth/change-password", pw);
                toast("success", "Password changed. Please sign in again.");
                setTimeout(() => window.location.assign("/login"), 1200);
              } catch (x) {
                toast("error", errMsg(x));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="Current password">
              <Input
                type="password"
                required
                autoComplete="current-password"
                value={pw.currentPassword}
                onChange={(e) =>
                  setPw({ ...pw, currentPassword: e.target.value })
                }
              />
            </Field>
            <Field
              label="New password"
              hint="At least 10 characters with upper-case, lower-case and a digit."
            >
              <Input
                type="password"
                required
                autoComplete="new-password"
                value={pw.newPassword}
                onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
              />
            </Field>
            <button className="btn-primary" disabled={busy}>
              {busy && <Spinner />}Change password
            </button>
          </form>
        </Card>
      </div>
    </>
  );
}
