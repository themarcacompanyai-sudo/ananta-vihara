import { requireStaffPage } from "@/server/auth/session";
import { q } from "@/server/db";
import { Card } from "@/components/admin/ui";
type SearchRow = {
  keys: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};
async function search() {
  const { GSC_SITE: site, GSC_ACCESS_TOKEN: token } = process.env;
  if (!site || !token)
    return "Set GSC_SITE and GSC_ACCESS_TOKEN to connect Search Console.";
  const day = (n: number) =>
    new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  try {
    const res = await fetch(
      "https://www.googleapis.com/webmasters/v3/sites/" +
        encodeURIComponent(site) +
        "/searchAnalytics/query",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          startDate: day(28),
          endDate: day(1),
          dimensions: ["query", "page"],
          rowLimit: 25000,
        }),
      },
    );
    if (!res.ok) throw Error();
    return ((await res.json()).rows ?? []) as SearchRow[];
  } catch {
    return "Search Console unavailable. Check property access and renew the OAuth token.";
  }
}
function table(rows: Record<string, string | number>[]) {
  return rows.length ? (
    <div className="overflow-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            {Object.keys(rows[0]).map((k) => (
              <th className="p-2" key={k}>
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-mist">
              {Object.values(r).map((v, j) => (
                <td className="p-2" key={j}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p>No observations in this period.</p>
  );
}
export default async function Analytics() {
  await requireStaffPage("analytics.view");
  const rows = await search();
  const events = await q<
    Record<string, string | number>
  >(`with events as (select * from analytics_events where created_at>=now()-interval '28 days'), landings as (
select distinct on(session_id) session_id,path landing, (utm_medium='organic' or (utm_medium is null and referrer_host ~ '(^|[.])(google|bing|duckduckgo|yahoo)[.]')) organic from events where event_type='page_view' and session_id <> 'anon' order by session_id,id)
select coalesce(case when organic then landing else e.path end,'/') as page,case when organic then 'Search entry' else 'Page' end as scope,
count(*) filter(where event_type='page_view' and locale='en') english,count(*) filter(where event_type='page_view' and locale='ta') tamil,
count(*) filter(where event_type='engaged') engaged,count(*) filter(where event_type='internal_click') clicks,count(*) filter(where event_type='return_visit') returning_visits,count(*) filter(where event_type='enquiry') enquiries,count(*) filter(where event_type='reservation') bookings
from events e left join landings using(session_id) group by 1,2 order by count(*) filter(where event_type='page_view') desc limit 200`);
  const report = (list: SearchRow[]) =>
    table(
      list
        .slice(0, 25)
        .map((r) => ({
          query: r.keys[0],
          page: new URL(r.keys[1]).pathname,
          clicks: r.clicks,
          impressions: r.impressions,
          CTR: (r.ctr * 100).toFixed(1) + "%",
          position: r.position.toFixed(1),
        })),
    );
  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl">Search & content · 28 days</h1>
      <Card title="Google Search Console">
        {typeof rows === "string" ? rows : report(rows)}
      </Card>
      {typeof rows !== "string" && (
        <>
          <Card title="Festival searches">
            {report(
              rows.filter(
                (r) =>
                  r.keys[1].includes("/festivals/") ||
                  /festival|திருவிழா/i.test(r.keys[0]),
              ),
            )}
          </Card>
          <Card title="Queries ranking 4–20 by impressions">
            {report(
              rows
                .filter((r) => r.position >= 4 && r.position <= 20)
                .sort((a, b) => b.impressions - a.impressions),
            )}
          </Card>
        </>
      )}
      <Card title="Audience and conversions">
        <p className="mb-5">
          Search entries group session activity under the first page using
          estimated organic attribution. Engagement counts pages visible at 30
          seconds. Bookings count reservations created, including unpaid ones.
        </p>
        {table(events)}
      </Card>
      <Card title="Most viewed articles and temples">
        {table(
          await q<Record<string, string | number>>(
            `select path,count(*) views from analytics_events where created_at>=now()-interval '28 days' and event_type in ('article_view','temple_view','festival_view') group by path order by views desc limit 50`,
          ),
        )}
      </Card>
    </div>
  );
}
