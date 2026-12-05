import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { list, post, patch, del, errMsg, get } from "../lib/api";
import { useAuth } from "../lib/auth";
import { pick, fmtDate, fmtMoney } from "../lib/util";
import {
  Badge,
  Card,
  Confirm,
  Empty,
  ErrorState,
  Field,
  Input,
  Modal,
  PageHeader,
  Pager,
  SearchBox,
  Select,
  Skeleton,
  Spinner,
  Textarea,
  useToast,
} from "./ui";

export interface FieldDef {
  name: string;
  label: string;
  type?:
    | "text"
    | "number"
    | "date"
    | "select"
    | "ref"
    | "multiref"
    | "textarea"
    | "checkbox"
    | "password"
    | "email"
    | "time";
  required?: boolean;
  options?: { value: string; label: string }[];
  ref?: string;
  refLabel?: (o: any) => string;
  hint?: string;
  createOnly?: boolean;
  min?: number;
  max?: number;
  step?: number;
}
export interface ColumnDef {
  key: string;
  label: string;
  render?: (row: any) => React.ReactNode;
  type?: "badge" | "date" | "money" | "bool";
}
export interface RowAction {
  label: string;
  show?: (row: any) => boolean;
  run: (row: any, refresh: () => void) => Promise<any> | void;
  confirm?: string;
  danger?: boolean;
}
export interface ResourceConfig {
  resource: string;
  title: string;
  subtitle?: string;
  columns: ColumnDef[];
  fields?: FieldDef[];
  filters?: {
    name: string;
    label: string;
    options: { value: string; label: string }[];
  }[];
  searchPlaceholder?: string;
  createPath?: string;
  actions?: RowAction[];
  defaultSort?: string;
  singular?: string;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  transformOut?: (v: any, editing: any) => any;
  transformIn?: (row: any) => any;
  extraHeader?: React.ReactNode;
  params?: Record<string, any>;
}
const refCache = new Map<string, Promise<any[]>>();
export const loadRefs = (resource: string) => {
  if (!refCache.has(resource))
    refCache.set(
      resource,
      list(`/${resource}`, { limit: 200 })
        .then((p) => p.rows)
        .catch(() => {
          refCache.delete(resource);
          return [];
        }),
    );
  return refCache.get(resource)!;
};
export const clearRefCache = () => refCache.clear();
const defaultLabel = (o: any) =>
  o.name ||
  o.title ||
  o.code ||
  o.regNo ||
  o.user?.name ||
  o.plate ||
  o.invoiceNo ||
  o._id;
const lbl = (o: any) =>
  o.user?.name
    ? `${o.user.name}${o.regNo ? " · " + o.regNo : o.employeeId ? " · " + o.employeeId : ""}`
    : o.code && o.title
      ? `${o.code} — ${o.title}`
      : o.code && o.name
        ? `${o.name} (${o.code})`
        : defaultLabel(o);

export function RefSelect({
  resource,
  value,
  onChange,
  multi,
  label = lbl,
  required,
  placeholder = "Select…",
}: {
  resource: string;
  value: any;
  onChange: (v: any) => void;
  multi?: boolean;
  label?: (o: any) => string;
  required?: boolean;
  placeholder?: string;
}) {
  const [opts, setOpts] = useState<any[] | null>(null);
  useEffect(() => {
    loadRefs(resource).then(setOpts);
  }, [resource]);
  if (!opts) return <Skeleton className="h-9" />;
  if (multi)
    return (
      <select
        multiple
        className="input h-28"
        value={value || []}
        onChange={(e) =>
          onChange([...e.target.selectedOptions].map((o) => o.value))
        }
      >
        {opts.map((o) => (
          <option key={o._id} value={o._id}>
            {label(o)}
          </option>
        ))}
      </select>
    );
  return (
    <Select
      required={required}
      value={value || ""}
      onChange={(e) => onChange(e.target.value || undefined)}
    >
      <option value="">{placeholder}</option>
      {opts.map((o) => (
        <option key={o._id} value={o._id}>
          {label(o)}
        </option>
      ))}
    </Select>
  );
}
export function FormFields({
  fields,
  values,
  setValues,
  errors,
  editing,
}: {
  fields: FieldDef[];
  values: any;
  setValues: (v: any) => void;
  errors: Record<string, string>;
  editing: boolean;
}) {
  const set = (n: string, v: any) => setValues({ ...values, [n]: v });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields
        .filter((f) => !(editing && f.createOnly))
        .map((f) => {
          const v = values[f.name];
          const wide = f.type === "textarea" || f.type === "multiref";
          let input: React.ReactNode;
          switch (f.type) {
            case "textarea":
              input = (
                <Textarea
                  required={f.required}
                  value={v ?? ""}
                  onChange={(e) => set(f.name, e.target.value)}
                />
              );
              break;
            case "select":
              input = (
                <Select
                  required={f.required}
                  value={v ?? ""}
                  onChange={(e) => set(f.name, e.target.value)}
                >
                  <option value="">Select…</option>
                  {f.options!.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              );
              break;
            case "ref":
              input = (
                <RefSelect
                  resource={f.ref!}
                  value={v}
                  onChange={(x) => set(f.name, x)}
                  label={f.refLabel}
                  required={f.required}
                />
              );
              break;
            case "multiref":
              input = (
                <RefSelect
                  resource={f.ref!}
                  multi
                  value={v}
                  onChange={(x) => set(f.name, x)}
                  label={f.refLabel}
                />
              );
              break;
            case "checkbox":
              input = (
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[#D4AF37]"
                  checked={!!v}
                  onChange={(e) => set(f.name, e.target.checked)}
                />
              );
              break;
            case "number":
              input = (
                <Input
                  type="number"
                  min={f.min}
                  max={f.max}
                  step={f.step ?? "any"}
                  required={f.required}
                  value={v ?? ""}
                  onChange={(e) =>
                    set(
                      f.name,
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                    )
                  }
                />
              );
              break;
            default:
              input = (
                <Input
                  type={f.type || "text"}
                  required={f.required}
                  value={v ?? ""}
                  onChange={(e) => set(f.name, e.target.value)}
                  autoComplete={
                    f.type === "password" ? "new-password" : undefined
                  }
                />
              );
          }
          return (
            <div key={f.name} className={wide ? "sm:col-span-2" : ""}>
              <Field
                label={f.label + (f.required ? " *" : "")}
                error={errors[f.name]}
                hint={f.hint}
              >
                {input}
              </Field>
            </div>
          );
        })}
    </div>
  );
}
const cell = (c: ColumnDef, row: any) => {
  if (c.render) return c.render(row);
  const v = pick(row, c.key);
  if (v === undefined || v === null || v === "")
    return <span className="opacity-40">—</span>;
  if (c.type === "badge") return <Badge value={String(v)} />;
  if (c.type === "date") return fmtDate(v);
  if (c.type === "money") return fmtMoney(v);
  if (c.type === "bool")
    return <Badge value={v ? "Yes" : "No"} tone={v ? "green" : "gray"} />;
  if (Array.isArray(v)) return v.length;
  return String(v);
};
export function ResourcePage(cfg: ResourceConfig) {
  const { can } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0, limit: 15 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<any | null>(null);
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<any>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<any>(null);
  const [pending, setPending] = useState<{ a: RowAction; row: any } | null>(
    null,
  );
  const canCreate =
    cfg.canCreate !== false && !!cfg.fields && can(cfg.resource, "create");
  const canEdit =
    cfg.canEdit !== false && !!cfg.fields && can(cfg.resource, "update");
  const canDelete = cfg.canDelete !== false && can(cfg.resource, "delete");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const p = await list(`/${cfg.resource}`, {
        page,
        limit: 15,
        q,
        sort: cfg.defaultSort,
        ...filters,
        ...cfg.params,
      });
      setRows(p.rows);
      setMeta(p.meta);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [
    cfg.resource,
    page,
    q,
    JSON.stringify(filters),
    JSON.stringify(cfg.params),
  ]); // eslint-disable-line
  useEffect(() => {
    load();
  }, [load]);
  const openNew = () => {
    setEditing(null);
    setValues({});
    setErrors({});
    setOpen(true);
  };
  const openEdit = (r: any) => {
    const v: any = { ...(cfg.transformIn ? cfg.transformIn(r) : r) };
    for (const f of cfg.fields || []) {
      const x = v[f.name];
      if (f.type === "ref" && x && typeof x === "object") v[f.name] = x._id;
      if (f.type === "multiref" && Array.isArray(x))
        v[f.name] = x.map((y: any) => y._id || y);
      if (f.type === "date" && x) v[f.name] = String(x).slice(0, 10);
    }
    setEditing(r);
    setValues(v);
    setErrors({});
    setOpen(true);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const body = cfg.transformOut
        ? cfg.transformOut(values, editing)
        : values;
      if (editing) await patch(`/${cfg.resource}/${editing._id}`, body);
      else await post(cfg.createPath || `/${cfg.resource}`, body);
      toast("success", `${cfg.singular || cfg.title} saved`);
      setOpen(false);
      clearRefCache();
      load();
    } catch (err: any) {
      const d = err?.response?.data?.details;
      if (Array.isArray(d)) {
        const m: any = {};
        d.forEach((x: any) => {
          if (x.path) m[x.path] = x.message;
        });
        setErrors(m);
      }
      toast("error", errMsg(err));
    } finally {
      setSaving(false);
    }
  };
  const doDelete = async () => {
    try {
      await del(`/${cfg.resource}/${toDelete._id}`);
      toast("success", "Deleted");
      setToDelete(null);
      clearRefCache();
      load();
    } catch (e) {
      toast("error", errMsg(e));
      setToDelete(null);
    }
  };
  const runAction = async (a: RowAction, row: any) => {
    try {
      await a.run(row, load);
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  const hasActions = canEdit || canDelete || (cfg.actions?.length ?? 0) > 0;
  return (
    <>
      <PageHeader
        title={cfg.title}
        subtitle={cfg.subtitle}
        actions={
          canCreate ? (
            <button className="btn-primary" onClick={openNew}>
              <Plus className="h-4 w-4" />
              New {cfg.singular || ""}
            </button>
          ) : undefined
        }
      />
      {cfg.extraHeader}
      <Card className="!p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-navy-100 p-4 dark:border-navy-700">
          <div className="w-full sm:w-72">
            <SearchBox
              value={q}
              onChange={(v) => {
                setPage(1);
                setQ(v);
              }}
              placeholder={cfg.searchPlaceholder}
            />
          </div>
          {cfg.filters?.map((f) => (
            <Select
              key={f.name}
              aria-label={f.label}
              className="!w-auto"
              value={filters[f.name] || ""}
              onChange={(e) => {
                setPage(1);
                setFilters({ ...filters, [f.name]: e.target.value });
              }}
            >
              <option value="">{f.label}: all</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          ))}
        </div>
        {error ? (
          <ErrorState message={error} retry={load} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead className="bg-navy-50/60 dark:bg-navy-800/60">
                <tr>
                  {cfg.columns.map((c) => (
                    <th key={c.key} className="th" scope="col">
                      {c.label}
                    </th>
                  ))}
                  {hasActions && <th className="th text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
                {loading
                  ? Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i}>
                        {cfg.columns.map((c) => (
                          <td key={c.key} className="td">
                            <Skeleton className="h-4" />
                          </td>
                        ))}
                        {hasActions && <td className="td" />}
                      </tr>
                    ))
                  : rows.map((r) => (
                      <tr
                        key={r._id}
                        className="hover:bg-navy-50/50 dark:hover:bg-navy-800/50"
                      >
                        {cfg.columns.map((c) => (
                          <td key={c.key} className="td">
                            {cell(c, r)}
                          </td>
                        ))}
                        {hasActions && (
                          <td className="td">
                            <div className="flex flex-wrap justify-end gap-1">
                              {cfg.actions
                                ?.filter((a) => !a.show || a.show(r))
                                .map((a) => (
                                  <button
                                    key={a.label}
                                    className={
                                      a.danger
                                        ? "btn-outline !px-2 !py-1 text-xs !text-red-600"
                                        : "btn-outline !px-2 !py-1 text-xs"
                                    }
                                    onClick={() =>
                                      a.confirm
                                        ? setPending({ a, row: r })
                                        : runAction(a, r)
                                    }
                                  >
                                    {a.label}
                                  </button>
                                ))}
                              {canEdit && (
                                <button
                                  aria-label="Edit"
                                  className="btn-ghost !p-2"
                                  onClick={() => openEdit(r)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  aria-label="Delete"
                                  className="btn-ghost !p-2 text-red-600"
                                  onClick={() => setToDelete(r)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
              </tbody>
            </table>
            {!loading && !rows.length && (
              <Empty
                title={
                  q || Object.values(filters).some(Boolean)
                    ? "No matching records"
                    : `No ${cfg.title.toLowerCase()} yet`
                }
                hint={
                  canCreate && !q
                    ? "Use the “New” button to add the first one."
                    : undefined
                }
              />
            )}
          </div>
        )}
        {!error && (
          <Pager
            page={meta.page}
            pages={meta.pages}
            total={meta.total}
            onPage={setPage}
          />
        )}
      </Card>
      {cfg.fields && (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title={`${editing ? "Edit" : "New"} ${cfg.singular || cfg.title}`}
          wide
        >
          <form onSubmit={save}>
            <FormFields
              fields={cfg.fields}
              values={values}
              setValues={setValues}
              errors={errors}
              editing={!!editing}
            />
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setOpen(false)}
              >
                Cancel
              </button>
              <button className="btn-primary" disabled={saving}>
                {saving && <Spinner />}Save
              </button>
            </div>
          </form>
        </Modal>
      )}
      <Confirm
        open={!!toDelete}
        danger
        title="Delete record"
        message="This action cannot be undone. Related records may prevent deletion."
        onConfirm={doDelete}
        onClose={() => setToDelete(null)}
      />
      <Confirm
        open={!!pending}
        title={pending?.a.label || ""}
        danger={pending?.a.danger}
        message={pending?.a.confirm || ""}
        onConfirm={async () => {
          const p = pending!;
          setPending(null);
          await runAction(p.a, p.row);
        }}
        onClose={() => setPending(null)}
      />
    </>
  );
}
