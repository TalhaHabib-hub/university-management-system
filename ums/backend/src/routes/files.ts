import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { env } from "../config/env";
import { Document } from "../models";
import { ah, ok } from "../utils/async";
import { bad, forbid, notFound } from "../utils/errors";
import { randomToken } from "../utils/crypto";
import { requirePerm } from "../middleware/auth";

const ALLOWED: Record<
  string,
  { ext: string[]; magic: (b: Buffer) => boolean }
> = {
  "application/pdf": {
    ext: [".pdf"],
    magic: (b) => b.slice(0, 4).toString() === "%PDF",
  },
  "image/png": {
    ext: [".png"],
    magic: (b) => b[0] === 0x89 && b.slice(1, 4).toString() === "PNG",
  },
  "image/jpeg": {
    ext: [".jpg", ".jpeg"],
    magic: (b) => b[0] === 0xff && b[1] === 0xd8,
  },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
    ext: [".docx"],
    magic: (b) => b.slice(0, 2).toString() === "PK",
  },
};
export const filesRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.storage.maxMb * 1024 * 1024, files: 1 },
});
filesRouter.post(
  "/",
  requirePerm("documents", "create"),
  upload.single("file"),
  ah(async (req, res) => {
    const f = req.file;
    if (!f) throw bad('No file provided (field name "file")');
    const rule = ALLOWED[f.mimetype];
    const ext = path.extname(f.originalname).toLowerCase();
    if (!rule || !rule.ext.includes(ext))
      throw bad("File type not allowed. Allowed: PDF, PNG, JPG, DOCX");
    if (!rule.magic(f.buffer))
      throw bad("File content does not match its declared type");
    fs.mkdirSync(env.storage.uploadDir, { recursive: true });
    const stored = randomToken(16) + ext; // never trust client file names
    if (env.storage.driver !== "local")
      throw bad(
        "Cloud storage driver is not implemented; use STORAGE_DRIVER=local",
      );
    fs.writeFileSync(path.join(env.storage.uploadDir, stored), f.buffer);
    const doc = await Document.create({
      name: String(req.body.name || f.originalname).slice(0, 200),
      originalName: f.originalname.slice(0, 200),
      mime: f.mimetype,
      size: f.size,
      path: stored,
      owner: req.auth!.id,
      category: String(req.body.category || "general").slice(0, 50),
      visibility: ["private", "public", "staff"].includes(req.body.visibility)
        ? req.body.visibility
        : "private",
    });
    ok(res, doc, undefined, 201);
  }),
);
const STAFF = [
  "super_admin",
  "principal",
  "admission",
  "hr",
  "exam_controller",
  "finance",
  "hod",
  "teacher",
];
filesRouter.get(
  "/:id/download",
  ah(async (req, res) => {
    const d: any = await Document.findById(req.params.id);
    if (!d) throw notFound("Document not found");
    const mine = String(d.owner) === req.auth!.id;
    if (
      !(
        mine ||
        d.visibility === "public" ||
        (d.visibility === "staff" && STAFF.includes(req.auth!.role)) ||
        ["super_admin", "admission"].includes(req.auth!.role)
      )
    )
      throw forbid();
    const full = path.join(env.storage.uploadDir, path.basename(d.path));
    if (!fs.existsSync(full)) throw notFound("File missing from storage");
    res.setHeader("Content-Type", d.mime);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(d.originalName || d.name)}"`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    fs.createReadStream(full).pipe(res);
  }),
);
