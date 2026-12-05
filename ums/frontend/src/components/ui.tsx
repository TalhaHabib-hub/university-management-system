import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  X,
  Inbox,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Info,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { cls, statusTone, humanize } from "../lib/util";

// ---------- toast ----------
type Toast = { id: number; kind: "success" | "error" | "info"; msg: string };
const ToastCtx = createContext<{
  toast: (kind: Toast["kind"], msg: string) => void;
}>({ toast: () => {} });
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const toast = useCallback((kind: Toast["kind"], msg: string) => {
    const id = Date.now() + Math.random();
    setItems((i) => [...i, { id, kind, msg }]);
    setTimeout(() => setItems((i) => i.filter((t) => t.id !== id)), 5000);
  }, []);
  return (
    <ToastCtx.Provider value={{ toast }}>
      {children}
      <div
        className="fixed bottom-4 right-4 z-[100] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
        role="status"
        aria-live="polite"
      >
        {items.map((t) => (
          <div
            key={t.id}
            className={cls(
              "card flex items-start gap-2 p-3 text-sm shadow-lg",
              t.kind === "error" && "border-red-300",
              t.kind === "success" && "border-emerald-300",
            )}
          >
            {t.kind === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : t.kind === "error" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
            )}
            <span className="flex-1">{t.msg}</span>
            <button
              aria-label="Dismiss"
              onClick={() => setItems((i) => i.filter((x) => x.id !== t.id))}
            >
              <X className="h-4 w-4 opacity-60" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
// ---------- primitives ----------
export const Spinner = ({ className = "" }: { className?: string }) => (
  <Loader2 className={cls("h-4 w-4 animate-spin", className)} />
);
export const Skeleton = ({
  className = "h-4 w-full",
}: {
  className?: string;
}) => <div className={cls("skeleton", className)} />;
export function Badge({
  value,
  tone,
}: {
  value: string;
  tone?: ReturnType<typeof statusTone>;
}) {
  const t = tone || statusTone(value);
  const c = {
    green:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
    red: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
    amber:
      "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
    blue: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200",
    gray: "bg-navy-100 text-navy-700 dark:bg-navy-700 dark:text-navy-100",
  }[t];
  return (
    <span
      className={cls(
        "inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
        c,
      )}
    >
      {humanize(String(value))}
    </span>
  );
}
export function Card({
  title,
  action,
  children,
  className = "",
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cls("card p-5", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-navy dark:text-white">
            {title}
          </h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold text-navy dark:text-white">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm text-ink dark:text-navy-300">{subtitle}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}
export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: any;
  hint?: string;
}) {
  return (
    <div className="card relative overflow-hidden p-5">
      <div className="absolute inset-y-0 left-0 w-1 bg-gold" />
      <div className="text-xs font-semibold uppercase tracking-wide text-ink dark:text-navy-300">
        {label}
      </div>
      <div className="mt-2 font-display text-3xl font-bold text-navy dark:text-white">
        {typeof value === "number" ? value.toLocaleString() : value}
      </div>
      {hint && (
        <div className="mt-1 text-xs text-ink dark:text-navy-300">{hint}</div>
      )}
    </div>
  );
}
export const Empty = ({
  title = "Nothing here yet",
  hint,
}: {
  title?: string;
  hint?: string;
}) => (
  <div className="flex flex-col items-center gap-2 py-12 text-center">
    <Inbox className="h-10 w-10 text-navy-200" />
    <div className="font-semibold">{title}</div>
    {hint && (
      <div className="max-w-sm text-sm text-ink dark:text-navy-300">{hint}</div>
    )}
  </div>
);
export const ErrorState = ({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) => (
  <div
    role="alert"
    className="flex flex-col items-center gap-3 py-12 text-center"
  >
    <AlertTriangle className="h-10 w-10 text-red-500" />
    <div className="max-w-md text-sm">{message}</div>
    {retry && (
      <button className="btn-outline" onClick={retry}>
        Try again
      </button>
    )}
  </div>
);
export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
  footer?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", h);
    ref.current?.focus();
    return () => document.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-deep/60 p-4 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cls(
          "card my-8 w-full outline-none",
          wide ? "max-w-3xl" : "max-w-lg",
        )}
      >
        <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4 dark:border-navy-700">
          <h3 className="font-display text-lg font-semibold">{title}</h3>
          <button
            aria-label="Close"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-navy-50 dark:hover:bg-navy-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && (
          <div className="flex justify-end gap-2 border-t border-navy-100 px-5 py-3 dark:border-navy-700">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
export function Confirm({
  open,
  title,
  message,
  onConfirm,
  onClose,
  danger,
}: {
  open: boolean;
  title: string;
  message: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
  danger?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className={danger ? "btn-danger" : "btn-primary"}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy && <Spinner />}Confirm
          </button>
        </>
      }
    >
      <p className="text-sm">{message}</p>
    </Modal>
  );
}
// ---------- form fields ----------
export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && !error && (
        <span className="mt-1 block text-xs text-ink dark:text-navy-300">
          {hint}
        </span>
      )}
      {error && (
        <span role="alert" className="mt-1 block text-xs text-red-600">
          {error}
        </span>
      )}
    </label>
  );
}
export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>((p, r) => <input ref={r} {...p} className={cls("input", p.className)} />);
export const Select = (p: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...p} className={cls("input", p.className)} />
);
export const Textarea = (
  p: React.TextareaHTMLAttributes<HTMLTextAreaElement>,
) => <textarea rows={3} {...p} className={cls("input", p.className)} />;
export function SearchBox({
  value,
  onChange,
  placeholder = "Search…",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => onChange(v), 350);
    return () => clearTimeout(t);
  }, [v]); // debounce
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-navy-300" />
      <input
        aria-label="Search"
        className="input pl-9"
        placeholder={placeholder}
        value={v}
        onChange={(e) => setV(e.target.value)}
      />
    </div>
  );
}
export function Pager({
  page,
  pages,
  total,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  onPage: (p: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
      <span className="text-ink dark:text-navy-300">
        {total.toLocaleString()} record{total === 1 ? "" : "s"}
      </span>
      <div className="flex items-center gap-2">
        <button
          className="btn-outline px-2 py-1"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span>
          Page {page} of {Math.max(1, pages)}
        </span>
        <button
          className="btn-outline px-2 py-1"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      className="mb-4 flex gap-1 overflow-x-auto border-b border-navy-100 dark:border-navy-700"
      role="tablist"
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cls(
            "whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold",
            value === t.id
              ? "border-gold text-navy dark:text-white"
              : "border-transparent text-ink hover:text-navy dark:text-navy-300",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
// ---------- data loading hook ----------
export function useAsync<T>(fn: () => Promise<T>, deps: any[] = []) {
  const [state, setState] = useState<{
    data?: T;
    loading: boolean;
    error?: string;
  }>({ loading: true });
  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: undefined }));
    try {
      setState({ data: await fn(), loading: false });
    } catch (e: any) {
      const { errMsg } = await import("../lib/api");
      setState({ loading: false, error: errMsg(e) });
    }
  }, deps); // eslint-disable-line
  useEffect(() => {
    run();
  }, [run]);
  return { ...state, reload: run };
}
export function Async<T>({
  state,
  children,
  skeleton,
}: {
  state: { data?: T; loading: boolean; error?: string; reload: () => void };
  children: (d: T) => React.ReactNode;
  skeleton?: React.ReactNode;
}) {
  if (state.loading && !state.data)
    return (
      <>
        {skeleton || (
          <div className="space-y-3">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
          </div>
        )}
      </>
    );
  if (state.error)
    return <ErrorState message={state.error} retry={state.reload} />;
  return <>{children(state.data as T)}</>;
}
