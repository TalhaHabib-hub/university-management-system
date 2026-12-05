import { RequestHandler } from "express";
export const ah =
  (fn: (req: any, res: any, next: any) => Promise<any>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };
export const ok = (res: any, data: any, meta?: any, status = 200) =>
  res.status(status).json({ success: true, data, ...(meta ? { meta } : {}) });
