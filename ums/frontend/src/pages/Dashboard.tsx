import React from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import {
  ArrowRight,
  CalendarClock,
  Megaphone,
  Bell,
  Clock,
} from "lucide-react";
import { get } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  Async,
  Card,
  Empty,
  PageHeader,
  Skeleton,
  StatCard,
  useAsync,
} from "../components/ui";
import { fmtDate, fmtDateTime, humanize, ROLE_LABEL } from "../lib/util";

const PALETTE = [
  "#102A43",
  "#D4AF37",
  "#486581",
  "#A8871F",
  "#829AB1",
  "#E8CC6E",
  "#243B53",
  "#BCCCDC",
];
const CHART_TITLES: Record<string, string> = {
  enrollment: "New student records (last 6 months)",
  revenue: "Fees collected (last 6 months)",
  departments: "Students by department",
  admissions: "Applications by status",
  courses: "Enrolled students per course",
  attendance: "Attendance by course (%)",
  gpaTrend: "GPA by semester",
};
function ChartCard({
  id,
  data,
}: {
  id: string;
  data: { name: string; value: number }[];
}) {
  const empty = !data?.length || data.every((d) => !d.value);
  const pie = id === "departments" || id === "admissions";
  const line = id === "enrollment" || id === "revenue" || id === "gpaTrend";
  return (
    <Card title={CHART_TITLES[id] || humanize(id)}>
      {empty ? (
        <Empty
          title="No data yet"
          hint="This chart fills in as records are created."
        />
      ) : (
        <div className="h-64" role="img" aria-label={CHART_TITLES[id]}>
          <ResponsiveContainer>
            {pie ? (
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={50}
                  outerRadius={85}
                  paddingAngle={2}
                >
                  {data.map((_, i) => (
                    <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            ) : line ? (
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#BCCCDC55" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="#D4AF37"
                  strokeWidth={3}
                  dot={{ r: 4, fill: "#102A43" }}
                />
              </LineChart>
            ) : (
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#BCCCDC55" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#102A43" radius={[6, 6, 0, 0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
export default function Dashboard() {
  const { user } = useAuth();
  const st = useAsync(() => get("/dashboard"), []);
  const hour = new Date().getHours();
  const greet =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return (
    <>
      <PageHeader
        title={`${greet}, ${user!.name.split(" ")[0]}`}
        subtitle={`${ROLE_LABEL[user!.role]}${st.data?.semester ? " · " + st.data.semester.name : ""}`}
      />
      <Async
        state={st}
        skeleton={
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        }
      >
        {(d: any) => (
          <div className="space-y-6">
            {d.stats?.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {d.stats.map((s: any) => (
                  <StatCard key={s.label} {...s} />
                ))}
              </div>
            )}
            {d.quickActions?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {d.quickActions.map((q: any) => (
                  <Link key={q.to} to={q.to} className="btn-gold">
                    {q.label}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ))}
              </div>
            )}
            <div className="grid gap-6 lg:grid-cols-2">
              {Object.entries(d.charts || {}).map(([k, v]) => (
                <ChartCard key={k} id={k} data={v as any} />
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <Card title="Needs attention">
                {d.pending?.length ? (
                  <ul className="divide-y divide-navy-100 dark:divide-navy-700">
                    {d.pending.map((p: any) => (
                      <li
                        key={p.id}
                        className="flex items-center justify-between gap-2 py-2 text-sm"
                      >
                        <span>{p.title}</span>
                        <Link
                          to={p.link}
                          className="shrink-0 text-xs font-semibold text-gold-dark"
                        >
                          Open
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty title="Nothing pending" />
                )}
              </Card>
              <Card
                title={
                  user!.role === "super_admin"
                    ? "Recent activity"
                    : "Today's schedule"
                }
              >
                {d.recent?.length ? (
                  <ul className="divide-y divide-navy-100 dark:divide-navy-700">
                    {d.recent.map((r: any, i: number) => (
                      <li key={i} className="py-2 text-sm">
                        {r.action ? (
                          <>
                            <span className="font-semibold">
                              {r.user?.name || "System"}
                            </span>{" "}
                            · {r.action}{" "}
                            <span className="text-xs text-ink">
                              ({fmtDateTime(r.createdAt)})
                            </span>
                          </>
                        ) : (
                          <>
                            <Clock className="mr-1 inline h-3.5 w-3.5 text-gold" />
                            {r.title}
                            {r.room && (
                              <span className="text-ink"> · {r.room}</span>
                            )}
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty
                    title={
                      user!.role === "super_admin"
                        ? "No activity yet"
                        : "No classes today"
                    }
                  />
                )}
              </Card>
              <Card
                title="Upcoming events"
                action={<CalendarClock className="h-5 w-5 text-gold" />}
              >
                {d.events?.length ? (
                  <ul className="space-y-2">
                    {d.events.map((e: any, i: number) => (
                      <li key={i} className="flex items-center gap-3 text-sm">
                        <div className="w-14 shrink-0 rounded-lg bg-navy py-1 text-center text-[11px] font-semibold uppercase text-gold">
                          {fmtDate(e.date).split(",")[0]}
                        </div>
                        <span>{e.title}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty title="No upcoming events" />
                )}
              </Card>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card
                title="Announcements"
                action={<Megaphone className="h-5 w-5 text-gold" />}
              >
                {d.announcements?.length ? (
                  <ul className="space-y-3">
                    {d.announcements.map((a: any) => (
                      <li key={a._id}>
                        <div className="font-semibold">{a.title}</div>
                        <div className="line-clamp-2 text-sm text-ink dark:text-navy-300">
                          {a.body}
                        </div>
                        <div className="text-[11px] text-navy-300">
                          {fmtDate(a.createdAt)}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty title="No announcements" />
                )}
              </Card>
              <Card
                title="Recent notifications"
                action={<Bell className="h-5 w-5 text-gold" />}
              >
                {d.notifications?.length ? (
                  <ul className="divide-y divide-navy-100 dark:divide-navy-700">
                    {d.notifications.map((n: any) => (
                      <li key={n._id} className="py-2 text-sm">
                        <div className="font-semibold">{n.title}</div>
                        {n.body && (
                          <div className="text-xs text-ink dark:text-navy-300">
                            {n.body}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty title="No notifications" />
                )}
              </Card>
            </div>
          </div>
        )}
      </Async>
    </>
  );
}
