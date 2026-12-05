export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: any,
  ) {
    super(message);
  }
}
export const bad = (m: string, d?: any) => new AppError(400, m, d);
export const unauth = (m = "Authentication required") => new AppError(401, m);
export const forbid = (
  m = "You do not have permission to perform this action",
) => new AppError(403, m);
export const notFound = (m = "Resource not found") => new AppError(404, m);
export const conflict = (m: string, d?: any) => new AppError(409, m, d);
