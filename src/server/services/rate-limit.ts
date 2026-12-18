import { q } from "../db";
import { AppError } from "../errors";

/**
 * Fixed-window rate limit stored in Postgres, so it holds across serverless
 * instances. Throws 429 when the limit is exceeded.
 */
export async function rateLimit(bucket: string, limit: number, windowSeconds: number): Promise<void> {
  const windowStart = new Date(Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds * 1000);
  const [row] = await q<{ hits: number }>(
    `insert into rate_limits (bucket, window_start, hits) values ($1, $2, 1)
     on conflict (bucket, window_start) do update set hits = rate_limits.hits + 1
     returning hits`,
    [bucket, windowStart.toISOString()],
  );
  if (row.hits > limit) {
    throw new AppError("rate_limited", "Too many requests. Please wait a moment and try again.", 429);
  }
  if (Math.random() < 0.01) {
    await q("delete from rate_limits where window_start < now() - interval '1 day'");
  }
}
