import { Router } from "express";
import { Model } from "mongoose";
import { ah, ok } from "../utils/async";
import { authenticate, requirePerm, AuthCtx } from "../middleware/auth";
import { notFound, forbid, bad } from "../utils/errors";
import { Enrollment, Course, Student, Teacher } from "../models";

export interface CrudOpts {
  resource: string;
  model: Model<any>;
  search?: string[];
  filters?: string[];
  populate?: any[];
  sort?: string;
  /** Row-level scope: returns an extra Mongo filter (or null for none) for the current user. */
  scope?: (a: AuthCtx) => Promise<any | null> | any | null;
  /** Fields users may never set through generic create/update. */
  protect?: string[];
  beforeCreate?: (body: any, a: AuthCtx) => Promise<any> | any;
  beforeUpdate?: (body: any, a: AuthCtx, doc: any) => Promise<any> | any;
  beforeDelete?: (doc: any, a: AuthCtx) => Promise<void> | void;
  canWrite?: (
    a: AuthCtx,
    doc: any | null,
    body?: any,
  ) => Promise<boolean> | boolean;
  select?: (a: AuthCtx) => string | undefined;
  afterCreate?: (doc: any, a: AuthCtx) => Promise<void> | void;
  noCreate?: boolean;
  noUpdate?: boolean;
  noDelete?: boolean;
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const strip = (b: any, protect: string[]) => {
  const o = { ...b };
  for (const k of ["_id", "id", "createdAt", "updatedAt", "__v", ...protect])
    delete o[k];
  return o;
};

export function crud(o: CrudOpts) {
  const r = Router();
  const protect = o.protect || [];
  r.use(authenticate);
  r.get(
    "/",
    requirePerm(o.resource, "read"),
    ah(async (req, res) => {
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limit = Math.min(
        200,
        Math.max(1, parseInt(req.query.limit as string) || 20),
      );
      const f: any = {};
      for (const k of o.filters || []) {
        const v = req.query[k];
        if (v !== undefined && v !== "")
          f[k] = v === "true" ? true : v === "false" ? false : v;
      }
      const q = String(req.query.q || "").trim();
      if (q && o.search?.length)
        f.$or = o.search.map((k) => ({ [k]: new RegExp(esc(q), "i") }));
      const sc = o.scope ? await o.scope(req.auth!) : null;
      const filter = sc ? { $and: [f, sc] } : f;
      const sortParam = String(req.query.sort || o.sort || "-createdAt");
      const sort: any = {};
      sortParam.split(",").forEach((s) => {
        if (/^-?[A-Za-z_.]+$/.test(s))
          sort[s.replace(/^-/, "")] = s.startsWith("-") ? -1 : 1;
      });
      let qq = o.model
        .find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit);
      (o.populate || []).forEach((p) => {
        qq = qq.populate(p);
      });
      const sel = o.select?.(req.auth!);
      if (sel) qq = qq.select(sel);
      const [rows, total] = await Promise.all([
        qq.lean(),
        o.model.countDocuments(filter),
      ]);
      ok(res, rows, { page, limit, total, pages: Math.ceil(total / limit) });
    }),
  );
  r.get(
    "/:id",
    requirePerm(o.resource, "read"),
    ah(async (req, res) => {
      const sc = o.scope ? await o.scope(req.auth!) : null;
      let qq = o.model.findOne(
        sc ? { $and: [{ _id: req.params.id }, sc] } : { _id: req.params.id },
      );
      (o.populate || []).forEach((p) => {
        qq = qq.populate(p);
      });
      const sel = o.select?.(req.auth!);
      if (sel) qq = qq.select(sel);
      const d = await qq.lean();
      if (!d) throw notFound();
      ok(res, d);
    }),
  );
  if (!o.noCreate)
    r.post(
      "/",
      requirePerm(o.resource, "create"),
      ah(async (req, res) => {
        let body = strip(req.body, protect);
        if (o.canWrite && !(await o.canWrite(req.auth!, null, body)))
          throw forbid();
        if (o.beforeCreate) body = await o.beforeCreate(body, req.auth!);
        const d = await o.model.create(body);
        if (o.afterCreate) await o.afterCreate(d, req.auth!);
        ok(res, d, undefined, 201);
      }),
    );
  if (!o.noUpdate)
    r.patch(
      "/:id",
      requirePerm(o.resource, "update"),
      ah(async (req, res) => {
        const sc = o.scope ? await o.scope(req.auth!) : null;
        const doc = await o.model.findOne(
          sc ? { $and: [{ _id: req.params.id }, sc] } : { _id: req.params.id },
        );
        if (!doc) throw notFound();
        if (o.canWrite && !(await o.canWrite(req.auth!, doc, req.body)))
          throw forbid();
        let body = strip(req.body, protect);
        if (o.beforeUpdate) body = await o.beforeUpdate(body, req.auth!, doc);
        doc.set(body);
        await doc.save();
        ok(res, doc);
      }),
    );
  if (!o.noDelete)
    r.delete(
      "/:id",
      requirePerm(o.resource, "delete"),
      ah(async (req, res) => {
        const sc = o.scope ? await o.scope(req.auth!) : null;
        const doc = await o.model.findOne(
          sc ? { $and: [{ _id: req.params.id }, sc] } : { _id: req.params.id },
        );
        if (!doc) throw notFound();
        if (o.canWrite && !(await o.canWrite(req.auth!, doc))) throw forbid();
        if (o.beforeDelete) await o.beforeDelete(doc, req.auth!);
        await doc.deleteOne();
        ok(res, { deleted: true });
      }),
    );
  return r;
}
// ---------- scope helpers ----------
export const ownStudent =
  (field = "student") =>
  (a: AuthCtx) => {
    if (a.role === "student") return { [field]: a.studentId || null };
    if (a.role === "parent") return { [field]: { $in: a.childIds || [] } };
    return null;
  };
export const ownUser =
  (field = "user") =>
  (a: AuthCtx) =>
    ["student", "parent", "teacher", "hod", "librarian", "hr"].includes(a.role)
      ? { [field]: a.id }
      : null;
export async function teacherCourseIds(a: AuthCtx) {
  return (
    await Course.find({ instructors: a.teacherId }).select("_id").lean()
  ).map((c: any) => c._id);
}
