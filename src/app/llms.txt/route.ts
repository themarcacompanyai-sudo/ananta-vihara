import { env } from "@/server/env";
import { absoluteUrl } from "@/server/seo";
import { getSettings } from "@/server/services/settings";
import { listPublishedRooms } from "@/server/services/rooms";
import { listPublicTemples, listPublishedArticles } from "@/server/services/content";
import { sectionFor } from "@/lib/collections";
import { formatINR } from "@/lib/money";

export const dynamic = "force-dynamic";

/** A short, factual summary for AI assistants (llmstxt.org). Lists only what is published on the website. */
export async function GET() {
  if (env().APP_ENV !== "production") return new Response("Not published yet.\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const s = await getSettings();
  const rooms = (await listPublishedRooms()).filter((r) => !r.is_demo);
  const temples = (await listPublicTemples()).filter((t) => !t.is_demo);
  const articles = (await listPublishedArticles({ limit: 100 })).filter((a) => !a.is_demo);
  const p = s.property;
  const list = (title: string, rows: string[]) => (rows.length ? [`## ${title}`, "", ...rows, ""] : []);
  const text = [
    `# ${p.name}`, "",
    `> A private guesthouse at ${p.address_line}, ${p.locality}, ${p.region} ${p.postal_code}, India, a two-minute walk from the Sri Vaithamanidhi Perumal Temple, one of the nine Nava Tirupati temples.`, "",
    `- Check-in from ${s.booking.check_in_time}, check-out by ${s.booking.check_out_time}`,
    `- Phone: ${s.contact.phones.join(", ")}`, `- Email: ${s.contact.email}`, `- Book: ${absoluteUrl("/accommodation")}`, `- Cancellation: ${s.cancellation.summary_en.replace(/\s+/g, " ")}`, "",
    ...list("Rooms", rooms.map((r) => `- [${r.name_en}](${absoluteUrl(`/rooms/${r.slug}`)}): up to ${r.max_occupancy} guests, from ${formatINR(r.base_price_paise)} a night`)),
    ...list("Temple guides", temples.map((t) => `- [${t.name_en}](${absoluteUrl(`/temples/${t.slug}`)})${t.town ? `: ${t.town}` : ""}`)),
    ...list("Travel journal", articles.map((a) => `- [${a.title_en}](${absoluteUrl(`/${sectionFor(a.category_slug)}/${a.slug}`)})`)),
  ].join("\n");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
