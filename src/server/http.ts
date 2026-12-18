import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AppError } from "./errors";
import { rateLimit } from "./services/rate-limit";
import { assertSameOrigin } from "./auth/session";

export type ApiOk<T> = { data: T };
export type ApiErr = { error: { code: string; message: string; details?: unknown } };

export function ok<T>(data: T, init: ResponseInit = {}) {
  return NextResponse.json<ApiOk<T>>({ data }, init);
}

export function fail(code: string, message: string, status: number, details?: unknown) {
  return NextResponse.json<ApiErr>({ error: { code, message, details } }, { status });
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

type Ctx<P> = { params: Promise<P> };

/** Wraps a route handler with consistent errors, optional rate limiting and same-origin checks for writes. */
export function route<P = Record<string, string>>(
  handler: (req: NextRequest, ctx: Ctx<P>) => Promise<Response>,
  opts: { rate?: { bucket: string; limit: number; windowSeconds: number }; sameOrigin?: boolean } = {},
) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      if (opts.sameOrigin) assertSameOrigin(req.headers);
      if (opts.rate) await rateLimit(`${opts.rate.bucket}:${clientIp(req)}`, opts.rate.limit, opts.rate.windowSeconds);
      return await handler(req, ctx);
    } catch (e) {
      if (e instanceof AppError) return fail(e.code, e.message, e.status, e.details);
      if (e instanceof ZodError) {
        return fail("validation_error", e.issues[0]?.message ?? "Invalid request.", 422, e.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
      }
      if (e instanceof SyntaxError) return fail("bad_json", "Request body must be valid JSON.", 400);
      // A malformed id in the URL (Postgres "invalid input syntax", e.g. for uuid) is a missing record, not a server fault.
      if (typeof e === "object" && e !== null && (e as { code?: string }).code === "22P02") return fail("not_found", "Not found.", 404);
      console.error("[api] unhandled", req.method, req.nextUrl.pathname, e);
      return fail("internal_error", "Something went wrong. Please try again.", 500);
    }
  };
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  return schema.parse(await req.json());
}

export function query<T>(req: NextRequest, schema: ZodType<T>): T {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams));
}
