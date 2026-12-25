import { env } from "@/server/env";
import { safeEqual } from "@/server/crypto";
import { expireHoldsNow } from "@/server/services/bookings";
import { runDueActivity } from "@/server/services/desk";
import { deleteExpiredIdProofs } from "@/server/services/id-proofs";
import { publishDueArticles } from "@/server/services/content";
import { runAdsJob } from "@/server/services/ads";
import { q } from "@/server/db";

/** Vercel Cron: expire payment holds, publish scheduled articles, send due reminders, delete old ID proofs, prune old rows. */
export async function GET(req: Request) {
  const secret = env().CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new Response("unauthorized", { status: 401 });
  const expired = await expireHoldsNow();
  const published = await publishDueArticles();
  const messages = await runDueActivity(new Date(), 100);
  const idProofs = await deleteExpiredIdProofs();
  const ads = await runAdsJob();
  await q(`delete from otp_codes where expires_at < now() - interval '1 day'`);
  await q(`delete from rate_limits where window_start < now() - interval '1 day'`);
  return Response.json({ expired, published, messages, idProofs, ads });
}
