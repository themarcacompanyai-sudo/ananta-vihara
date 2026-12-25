import "server-only";
import { q1 } from "../db";
import { publishDueArticles } from "./content";
import { runDueActivity } from "./desk";

/**
 * The scheduled job only runs once a day, so due reminders and scheduled
 * articles are also picked up while staff use the admin: at most once every
 * five minutes across all servers. Never throws.
 */
export async function catchUp(now = new Date()): Promise<void> {
  try {
    const slot = new Date(Math.floor(now.getTime() / 300_000) * 300_000).toISOString();
    const mine = await q1(`insert into rate_limits (bucket, window_start, hits) values ('catch-up', $1, 1) on conflict (bucket, window_start) do nothing returning hits`, [slot]);
    if (!mine) return;
    await publishDueArticles();
    await runDueActivity(now, 10);
  } catch (e) {
    console.error("[catch-up] failed:", e instanceof Error ? e.message : e);
  }
}
