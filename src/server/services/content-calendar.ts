/** Editorial calendar: only records that exist in the database; it never proposes festival dates. */
import "server-only";
import { q } from "../db";
import { addDays, todayIST } from "@/lib/dates";

export async function contentCalendar(month: string) {
  const start = `${month}-01`;
  const end = addDays(`${addDays(`${month}-28`, 4).slice(0, 7)}-01`, 0); // first day of next month
  const today = todayIST();
  const [festivals, articles, pendingArticles, unverifiedFestivals, unverifiedTemples, opportunities] = await Promise.all([
    q<{ id: string; slug: string; name_en: string; starts_on: string; ends_on: string; status: string; verification_status: string }>(
      `select id, slug, name_en, starts_on::text, ends_on::text, status, verification_status from festivals
        where starts_on < $2::date and ends_on >= $1::date order by starts_on`,
      [start, end],
    ),
    q<{ id: string; slug: string; title_en: string; status: string; day: string }>(
      `select id, slug, title_en, status, to_char(coalesce(scheduled_for, published_at) at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day
         from articles where not is_demo and status in ('scheduled','published')
          and coalesce(scheduled_for, published_at) at time zone 'Asia/Kolkata' >= $1::date
          and coalesce(scheduled_for, published_at) at time zone 'Asia/Kolkata' < $2::date
        order by 4`,
      [start, end],
    ),
    q<{ id: string; title_en: string; slug: string; status: string; updated_at: Date }>(
      `select id, title_en, slug, status, updated_at from articles where not is_demo and status in ('draft','generated','pending_review','approved')
        order by case status when 'pending_review' then 0 when 'approved' then 1 else 2 end, updated_at desc limit 40`,
    ),
    q<{ id: string; name_en: string; starts_on: string }>(
      `select id, name_en, starts_on::text from festivals where verification_status <> 'verified' and status <> 'archived' and ends_on >= $1::date order by starts_on limit 20`,
      [today],
    ),
    q<{ id: string; name_en: string }>(`select id, name_en from temples where verification_status <> 'verified' order by name_en limit 20`),
    // Verified, published festivals in the next 90 days with no article linked to them yet.
    q<{ id: string; name_en: string; starts_on: string; temple: string | null }>(
      `select f.id, f.name_en, f.starts_on::text, t.name_en as temple from festivals f left join temples t on t.id = f.temple_id
        where f.status = 'published' and f.verification_status = 'verified' and f.starts_on between $1::date and $1::date + 90
          and not exists (select 1 from articles a where a.festival_id = f.id and a.status not in ('rejected','archived'))
        order by f.starts_on`,
      [today],
    ),
  ]);
  return { month, start, end, festivals, articles, pendingArticles, unverifiedFestivals, unverifiedTemples, opportunities };
}
