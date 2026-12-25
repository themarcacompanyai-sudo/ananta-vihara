import { q } from "@/server/db";
import { safeEqual } from "@/server/crypto";
import { internalKey } from "@/server/internal-key";
import { crawlerName } from "@/lib/domain/crawlers";
import { todayIST } from "@/lib/dates";

/** Counts a visit by a search or AI crawler. Only the site's own proxy can call it. */
export async function POST(req: Request) {
  if (!safeEqual(req.headers.get("x-av-internal") ?? "", internalKey())) return new Response(null, { status: 404 });
  const { ua, path } = (await req.json().catch(() => ({}))) as { ua?: unknown; path?: unknown };
  const bot = crawlerName(String(ua ?? ""));
  if (bot) {
    await q(
      `insert into crawler_visits (bot, day, hits, last_path) values ($1,$2,1,$3) on conflict (bot, day) do update set hits = crawler_visits.hits + 1, last_path = excluded.last_path, last_seen_at = now()`,
      [bot, todayIST(), String(path ?? "").slice(0, 300)]);
  }
  return new Response(null, { status: 204 });
}
