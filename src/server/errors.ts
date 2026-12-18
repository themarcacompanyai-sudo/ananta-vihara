/** Errors that are safe to show to the caller. Anything else becomes a generic 500. */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = "Resource") => new AppError("not_found", `${what} not found.`, 404);
export const forbidden = (msg = "You do not have permission to do this.") => new AppError("forbidden", msg, 403);
export const unauthorized = () => new AppError("unauthorized", "Please sign in.", 401);
export const conflict = (code: string, msg: string) => new AppError(code, msg, 409);
export const notConfigured = (what: string) =>
  new AppError("not_configured", `${what} is not configured on this server yet.`, 503);
