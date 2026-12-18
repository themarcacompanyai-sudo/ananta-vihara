import "server-only";
import { z } from "zod";
import { q, q1 } from "../db";
import { addDays, isIsoDate, todayIST } from "@/lib/dates";

/** Inclusive IST date range used by dashboards and reports. */
export const rangeSchema = z
  .object({
    from: z.string().refine(isIsoDate).optional(),
    to: z.string().refine(isIsoDate).optional(),
  })
  .transform((v) => {
    const today = todayIST();
    const from = v.from ?? `${today.slice(0, 7)}-01`;
    const to = v.to ?? addDays(`${addDays(`${today.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1);
    return to < from ? { from: to, to: from } : { from, to };
  });
export type Range = z.infer<typeof rangeSchema>;

const SOLD = `('confirmed','checked_in','checked_out')`;
const IST = (col: string) => `((${col}) at time zone 'Asia/Kolkata')::date`;

export async function dashboard(range: Range) {
  const today = todayIST();
  const [r] = await q<{
    reservations: number;
    arrivals: number;
    departures: number;
    in_house: number;
    pending: number;
    confirmed: number;
    cancelled: number;
    created: number;
    outstanding_paise: number;
    sold_nights: number;
    capacity_nights: number;
    revenue_paise: number;
    refunded_paise: number;
    upcoming_festivals: number;
    published_articles: number;
    unverified_content: number;
    open_tasks: number;
    new_enquiries: number;
  }>(
    `select
       (select count(*) from bookings where ${IST("created_at")} between $1 and $2)::int as reservations,
       (select count(*) from bookings where check_in = $3 and status in ('confirmed','checked_in','requested'))::int as arrivals,
       (select count(*) from bookings where check_out = $3 and status in ('confirmed','checked_in','checked_out'))::int as departures,
       (select count(*) from bookings where status = 'checked_in')::int as in_house,
       (select count(*) from bookings where status in ('pending_payment','requested'))::int as pending,
       (select count(*) from bookings where status = 'confirmed' and check_out >= $3)::int as confirmed,
       (select count(*) from bookings where status = 'cancelled' and ${IST("created_at")} between $1 and $2)::int as cancelled,
       (select count(*) from bookings where status not in ('expired') and ${IST("created_at")} between $1 and $2)::int as created,
       (select coalesce(sum(greatest(total_paise - amount_paid_paise + amount_refunded_paise, 0)), 0) from bookings where status in ('confirmed','checked_in'))::bigint as outstanding_paise,
       (select coalesce(sum(upper(daterange(check_in, check_out) * daterange($1::date, $2::date + 1)) - lower(daterange(check_in, check_out) * daterange($1::date, $2::date + 1))), 0)
          from bookings where status in ${SOLD} and daterange(check_in, check_out) && daterange($1::date, $2::date + 1))::int as sold_nights,
       ((select count(*) from physical_room_units u join rooms r on r.id = u.room_id where u.status <> 'retired' and r.status = 'published') * ($2::date - $1::date + 1))::int as capacity_nights,
       (select coalesce(sum(amount_paise), 0) from payments where status in ('captured','partially_refunded','refunded') and ${IST("coalesce(captured_at, created_at)")} between $1 and $2)::bigint as revenue_paise,
       (select coalesce(sum(amount_paise), 0) from refunds where status in ('processed','manual') and ${IST("coalesce(processed_at, created_at)")} between $1 and $2)::bigint as refunded_paise,
       (select count(*) from festivals where status = 'published' and ends_on >= $3 and starts_on <= $3::date + 60)::int as upcoming_festivals,
       (select count(*) from articles where status = 'published')::int as published_articles,
       ((select count(*) from temples where verification_status <> 'verified') + (select count(*) from festivals where verification_status <> 'verified'))::int as unverified_content,
       (select count(*) from housekeeping_tasks where status in ('open','in_progress'))::int as open_tasks,
       (select count(*) from contact_enquiries where status = 'new')::int as new_enquiries`,
    [range.from, range.to, today],
  );

  const popular = await q<{ name_en: string; nights: number; revenue_paise: number }>(
    `select r.name_en,
            coalesce(sum(upper(daterange(b.check_in, b.check_out) * daterange($1::date, $2::date + 1)) - lower(daterange(b.check_in, b.check_out) * daterange($1::date, $2::date + 1))) filter (where b.id is not null), 0)::int as nights,
            coalesce(sum(b.total_paise) filter (where b.check_in between $1 and $2), 0)::bigint as revenue_paise
       from rooms r left join bookings b on b.room_id = r.id and b.status in ${SOLD} and daterange(b.check_in, b.check_out) && daterange($1::date, $2::date + 1)
      group by r.id order by nights desc, r.name_en`,
    [range.from, range.to],
  );

  const funnel = await conversionFunnel(range);
  const movements = await q<{ id: string; reference: string; guest_name: string; room: string; kind: "arrival" | "departure"; status: string }>(
    `select b.id, b.reference, g.full_name as guest_name, r.name_en as room, 'arrival' as kind, b.status
       from bookings b join guests g on g.id = b.guest_id join rooms r on r.id = b.room_id
      where b.check_in = $1 and b.status in ('confirmed','checked_in','requested')
     union all
     select b.id, b.reference, g.full_name, r.name_en, 'departure', b.status
       from bookings b join guests g on g.id = b.guest_id join rooms r on r.id = b.room_id
      where b.check_out = $1 and b.status in ('confirmed','checked_in','checked_out')
     order by kind, reference`,
    [today],
  );
  return {
    ...r,
    occupancy: r.capacity_nights ? r.sold_nights / r.capacity_nights : null,
    cancellation_rate: r.created ? r.cancelled / r.created : null,
    net_revenue_paise: r.revenue_paise - r.refunded_paise,
    popular,
    funnel,
    movements,
  };
}

export async function conversionFunnel(range: Range) {
  const rows = await q<{ event_type: string; n: number }>(
    `select event_type, count(*)::int as n from analytics_events
      where ${IST("created_at")} between $1 and $2 and event_type in ('page_view','room_view','availability_search','booking_created','checkout_started','payment_succeeded')
      group by event_type`,
    [range.from, range.to],
  );
  const m = Object.fromEntries(rows.map((r) => [r.event_type, r.n]));
  const confirmed = await q1<{ n: number }>(`select count(*)::int as n from bookings where source = 'website' and status in ${SOLD} and ${IST("created_at")} between $1 and $2`, [range.from, range.to]);
  return [
    { step: "Page views", n: m.page_view ?? 0 },
    { step: "Room views", n: m.room_view ?? 0 },
    { step: "Availability searches", n: m.availability_search ?? 0 },
    { step: "Bookings started", n: m.booking_created ?? 0 },
    { step: "Checkouts opened", n: m.checkout_started ?? 0 },
    { step: "Confirmed website bookings", n: confirmed?.n ?? 0 },
  ];
}

/** Monthly series for the analytics charts (last `months` months, IST). */
export async function monthlySeries(months = 12) {
  const end = todayIST().slice(0, 7) + "-01";
  return q<{ month: string; revenue_paise: number; bookings: number; cancelled: number; sold_nights: number; capacity_nights: number }>(
    `with m as (select generate_series(($1::date - make_interval(months => $2 - 1))::date, $1::date, interval '1 month')::date as start)
     select to_char(m.start, 'YYYY-MM') as month,
            (select coalesce(sum(p.amount_paise), 0) from payments p where p.status in ('captured','partially_refunded','refunded') and date_trunc('month', ${IST("coalesce(p.captured_at, p.created_at)")}) = m.start)
            - (select coalesce(sum(f.amount_paise), 0) from refunds f where f.status in ('processed','manual') and date_trunc('month', ${IST("coalesce(f.processed_at, f.created_at)")}) = m.start) as revenue_paise,
            (select count(*) from bookings b where b.status not in ('expired') and date_trunc('month', ${IST("b.created_at")}) = m.start)::int as bookings,
            (select count(*) from bookings b where b.status = 'cancelled' and date_trunc('month', ${IST("b.created_at")}) = m.start)::int as cancelled,
            (select coalesce(sum(upper(daterange(b.check_in, b.check_out) * daterange(m.start, (m.start + interval '1 month')::date)) - lower(daterange(b.check_in, b.check_out) * daterange(m.start, (m.start + interval '1 month')::date))), 0)
               from bookings b where b.status in ${SOLD} and daterange(b.check_in, b.check_out) && daterange(m.start, (m.start + interval '1 month')::date))::int as sold_nights,
            ((select count(*) from physical_room_units u join rooms r on r.id = u.room_id where u.status <> 'retired' and r.status = 'published') * (((m.start + interval '1 month')::date) - m.start))::int as capacity_nights
       from m order by m.start`,
    [end, months],
  );
}

export async function breakdowns(range: Range) {
  const [status, source, rooms, traffic, articles, temples, channels, abandoned] = await Promise.all([
    q<{ key: string; n: number }>(`select status as key, count(*)::int as n from bookings where ${IST("created_at")} between $1 and $2 group by status order by n desc`, [range.from, range.to]),
    q<{ key: string; n: number }>(`select source as key, count(*)::int as n from bookings where status not in ('expired') and ${IST("created_at")} between $1 and $2 group by source order by n desc`, [range.from, range.to]),
    q<{ key: string; bookings: number; revenue_paise: number; views: number }>(
      `select r.name_en as key,
              (select count(*) from bookings b where b.room_id = r.id and b.status in ${SOLD} and ${IST("b.created_at")} between $1 and $2)::int as bookings,
              (select coalesce(sum(b.total_paise), 0) from bookings b where b.room_id = r.id and b.status in ${SOLD} and ${IST("b.created_at")} between $1 and $2)::bigint as revenue_paise,
              (select count(*) from analytics_events e where e.room_id = r.id and e.event_type = 'room_view' and ${IST("e.created_at")} between $1 and $2)::int as views
         from rooms r where r.deleted_at is null order by bookings desc, r.name_en`,
      [range.from, range.to],
    ),
    q<{ day: string; views: number }>(
      `select to_char(${IST("created_at")}, 'YYYY-MM-DD') as day, count(*)::int as views from analytics_events where event_type = 'page_view' and ${IST("created_at")} between $1 and $2 group by 1 order by 1`,
      [range.from, range.to],
    ),
    q<{ key: string; slug: string; views: number }>(
      `select a.title_en as key, a.slug, count(e.id)::int as views from analytics_events e join articles a on a.id = e.article_id
        where e.event_type = 'article_view' and ${IST("e.created_at")} between $1 and $2 group by a.id order by views desc limit 8`,
      [range.from, range.to],
    ),
    q<{ key: string; views: number }>(
      `select t.name_en as key, count(e.id)::int as views from analytics_events e join temples t on t.id = e.temple_id
        where e.event_type = 'temple_view' and ${IST("e.created_at")} between $1 and $2 group by t.id order by views desc limit 8`,
      [range.from, range.to],
    ),
    q<{ key: string; n: number }>(
      `select coalesce(nullif(utm_source, ''), nullif(referrer_host, ''), 'direct') as key, count(*)::int as n from analytics_events
        where event_type = 'page_view' and ${IST("created_at")} between $1 and $2 group by 1 order by n desc limit 8`,
      [range.from, range.to],
    ),
    q1<{ n: number }>(`select count(*)::int as n from bookings where status = 'expired' and ${IST("created_at")} between $1 and $2`, [range.from, range.to]),
  ]);
  const festivalTraffic = await q<{ key: string; views: number }>(
    `select f.name_en as key, count(e.id)::int as views from analytics_events e join festivals f on f.id = e.festival_id
      where e.event_type = 'festival_view' and ${IST("e.created_at")} between $1 and $2 group by f.id order by views desc limit 8`,
    [range.from, range.to],
  );
  return { status, source, rooms, traffic, articles, temples, channels, festivalTraffic, abandoned: abandoned?.n ?? 0 };
}
