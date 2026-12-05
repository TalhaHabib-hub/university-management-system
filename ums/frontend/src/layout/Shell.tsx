import React, { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  ChevronsLeft,
  ChevronsRight,
  GraduationCap,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  UserCircle,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { navFor, NavItem } from "../routes";
import { get, patch, post } from "../lib/api";
import { fmtDateTime, ROLE_LABEL, cls } from "../lib/util";
import { useToast } from "../components/ui";

export const BRAND = {
  name:
    (import.meta as any).env?.VITE_UNIVERSITY_NAME ||
    "University Management System",
  logo: (import.meta as any).env?.VITE_UNIVERSITY_LOGO || "",
};

function Notifications() {
  const { socket } = useAuth();
  const { toast } = useToast();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const load = () =>
    get("/notifications")
      .then(() => 0)
      .catch(() => 0);
  const refresh = async () => {
    try {
      const r = await (await import("../lib/api")).api.get("/notifications");
      setItems(r.data.data);
      setUnread(r.data.meta?.unread ?? 0);
    } catch {
      /* offline */
    }
  };
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    if (!socket) return;
    const h = (n: any) => {
      setItems((i) => [n, ...i].slice(0, 30));
      setUnread((u) => u + 1);
      toast("info", n.title);
    };
    socket.on("notification", h);
    return () => {
      socket.off("notification", h);
    };
  }, [socket]); // eslint-disable-line
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const readAll = async () => {
    await post("/notifications/read-all");
    setItems((i) => i.map((x) => ({ ...x, read: true })));
    setUnread(0);
  };
  const click = async (n: any) => {
    if (!n.read) {
      await patch(`/notifications/${n._id}/read`);
      setItems((i) =>
        i.map((x) => (x._id === n._id ? { ...x, read: true } : x)),
      );
      setUnread((u) => Math.max(0, u - 1));
    }
    if (n.link) {
      setOpen(false);
      nav(n.link);
    }
  };
  return (
    <div className="relative" ref={ref}>
      <button
        className="btn-ghost relative !p-2"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        onClick={() => setOpen(!open)}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-navy-deep">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="card absolute right-0 z-40 mt-2 w-80 max-w-[90vw] overflow-hidden shadow-xl">
          <div className="flex items-center justify-between border-b border-navy-100 px-4 py-3 dark:border-navy-700">
            <span className="font-semibold">Notifications</span>
            <button
              className="text-xs font-semibold text-gold-dark"
              onClick={readAll}
            >
              Mark all read
            </button>
          </div>
          <div className="max-h-96 divide-y divide-navy-100 overflow-y-auto dark:divide-navy-700">
            {items.length === 0 && (
              <div className="p-6 text-center text-sm text-ink">
                You're all caught up.
              </div>
            )}
            {items.map((n) => (
              <button
                key={n._id}
                onClick={() => click(n)}
                className={cls(
                  "block w-full px-4 py-3 text-left text-sm hover:bg-navy-50 dark:hover:bg-navy-800",
                  !n.read && "bg-gold/10",
                )}
              >
                <div className="font-semibold">{n.title}</div>
                {n.body && (
                  <div className="line-clamp-2 text-xs text-ink dark:text-navy-300">
                    {n.body}
                  </div>
                )}
                <div className="mt-1 text-[11px] text-navy-300">
                  {fmtDateTime(n.createdAt)}
                </div>
              </button>
            ))}
          </div>
          <NavLink
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-navy-100 px-4 py-2 text-center text-xs font-semibold text-gold-dark dark:border-navy-700"
          >
            View all
          </NavLink>
        </div>
      )}
    </div>
  );
}
function QuickSearch({ items }: { items: NavItem[] }) {
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const [focus, setFocus] = useState(false);
  const matches = useMemo(
    () =>
      q.trim()
        ? items
            .filter((i) => i.label.toLowerCase().includes(q.toLowerCase()))
            .slice(0, 6)
        : [],
    [q, items],
  );
  return (
    <div className="relative hidden w-72 md:block">
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-navy-300" />
      <input
        aria-label="Jump to page"
        className="input pl-9"
        placeholder="Jump to a page…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setTimeout(() => setFocus(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches[0]) {
            nav(matches[0].to);
            setQ("");
          }
        }}
      />
      {focus && matches.length > 0 && (
        <div className="card absolute z-40 mt-1 w-full overflow-hidden shadow-xl">
          {matches.map((m) => (
            <button
              key={m.to}
              className="block w-full px-3 py-2 text-left text-sm hover:bg-navy-50 dark:hover:bg-navy-800"
              onMouseDown={() => {
                nav(m.to);
                setQ("");
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export default function Shell() {
  const { user, logout, theme, setTheme } = useAuth();
  const loc = useLocation();
  const nav = useNavigate();
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem("ums-collapsed") === "1",
  );
  const [mobile, setMobile] = useState(false);
  const items = navFor(user!.role);
  const groups = useMemo(() => {
    const g: Record<string, NavItem[]> = {};
    items.forEach((i) => {
      (g[i.group || "General"] ||= []).push(i);
    });
    const order = [
      "Overview",
      "My Studies",
      "My Children",
      "Finance",
      "Academics",
      "Teaching",
      "Admissions",
      "Examinations",
      "People",
      "Staff",
      "Library",
      "Hostel",
      "Transport",
      "Campus Life",
      "University",
      "Governance",
      "Communication",
      "System",
      "Account",
    ];
    return Object.fromEntries(
      Object.entries(g).sort(
        (a, b) =>
          ((order.indexOf(a[0]) + 99) % 99) - ((order.indexOf(b[0]) + 99) % 99),
      ),
    );
  }, [items]);
  useEffect(() => setMobile(false), [loc.pathname]);
  useEffect(() => {
    try {
      localStorage.setItem("ums-collapsed", collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed]);
  const side = (
    <aside
      className={cls(
        "flex h-full flex-col bg-navy-deep text-navy-100 transition-all",
        collapsed ? "w-[72px]" : "w-64",
      )}
    >
      <div className="flex h-16 items-center gap-3 border-b border-white/10 px-4">
        {BRAND.logo ? (
          <img
            src={BRAND.logo}
            alt=""
            className="h-9 w-9 rounded-lg object-contain"
          />
        ) : (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold text-navy-deep">
            <GraduationCap className="h-5 w-5" />
          </div>
        )}
        {!collapsed && (
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-semibold text-white">
              {BRAND.name}
            </div>
            <div className="truncate text-[11px] text-gold">
              {ROLE_LABEL[user!.role]}
            </div>
          </div>
        )}
      </div>
      <nav
        className="flex-1 space-y-4 overflow-y-auto px-3 py-4"
        aria-label="Main"
      >
        {Object.entries(groups).map(([g, its]) => (
          <div key={g}>
            {!collapsed && (
              <div className="mb-1 px-3 text-[10px] font-bold uppercase tracking-widest text-navy-400">
                {g}
              </div>
            )}
            {its.map((i) => (
              <NavLink
                key={i.to}
                to={i.to}
                title={i.label}
                className={({ isActive }) =>
                  cls(
                    "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition",
                    isActive
                      ? "bg-gold text-navy-deep"
                      : "text-navy-200 hover:bg-white/10 hover:text-white",
                    collapsed && "justify-center",
                  )
                }
              >
                <i.icon className="h-5 w-5 shrink-0" />
                {!collapsed && <span className="truncate">{i.label}</span>}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <button
        className="hidden items-center justify-center gap-2 border-t border-white/10 py-3 text-xs text-navy-300 hover:text-white md:flex"
        onClick={() => setCollapsed(!collapsed)}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {collapsed ? (
          <ChevronsRight className="h-4 w-4" />
        ) : (
          <>
            <ChevronsLeft className="h-4 w-4" />
            Collapse
          </>
        )}
      </button>
    </aside>
  );
  return (
    <div className="flex h-screen overflow-hidden">
      <div className="hidden md:block">{side}</div>
      {mobile && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="w-64">{React.cloneElement(side as any, {})}</div>
          <div
            className="flex-1 bg-navy-deep/60"
            onClick={() => setMobile(false)}
          />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-navy-100 bg-white px-4 dark:border-navy-700 dark:bg-navy">
          <button
            className="btn-ghost !p-2 md:hidden"
            aria-label="Open menu"
            onClick={() => setMobile(true)}
          >
            <Menu className="h-5 w-5" />
          </button>
          <QuickSearch items={items} />
          <div className="flex-1" />
          <button
            className="btn-ghost !p-2"
            aria-label="Toggle dark mode"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? (
              <Sun className="h-5 w-5" />
            ) : (
              <Moon className="h-5 w-5" />
            )}
          </button>
          <Notifications />
          <button
            className="flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-navy-50 dark:hover:bg-navy-800"
            onClick={() => nav("/profile")}
            aria-label="Profile"
          >
            <UserCircle className="h-7 w-7 text-gold" />
            <div className="hidden text-left leading-tight sm:block">
              <div className="text-sm font-semibold">{user!.name}</div>
              <div className="text-[11px] text-ink dark:text-navy-300">
                {user!.email}
              </div>
            </div>
          </button>
          <button
            className="btn-ghost !p-2"
            aria-label="Log out"
            onClick={async () => {
              await logout();
              nav("/login");
            }}
          >
            <LogOut className="h-5 w-5" />
          </button>
        </header>
        {user!.demo && (
          <div className="bg-gold/20 px-4 py-1 text-center text-xs font-semibold text-navy-800 dark:text-gold-light">
            Demo account — data shown is seeded sample data, not real records.
          </div>
        )}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
