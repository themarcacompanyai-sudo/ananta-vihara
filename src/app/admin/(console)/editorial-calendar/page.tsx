import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { contentCalendar } from "@/server/services/content-calendar";
import { addDays, dayOfWeek, formatDate, todayIST } from "@/lib/dates";
import { Badge, Card, PageHeader, StatusBadge } from "@/components/admin/ui";

export const metadata = { title: "Editorial calendar" };
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function ContentCalendarPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireStaffPage("articles.manage");
  const sp = await searchParams;
  const today = todayIST();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const c = await contentCalendar(month);
  const prev = addDays(c.start, -1).slice(0, 7);
  const next = c.end.slice(0, 7);
  const lead = (dayOfWeek(c.start) + 6) % 7; // Monday-first grid
  const days: (string | null)[] = [...Array(lead).fill(null)];
  for (let d = c.start; d < c.end; d = addDays(d, 1)) days.push(d);
  while (days.length % 7) days.push(null);
  const monthName = new Date(`${c.start}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <PageHeader eyebrow="Spiritual tourism" title="Editorial calendar">
        Festivals and articles that exist in the system, laid out by date (Asia/Kolkata). The calendar never adds festivals on its own: new dates come only from verified festival records.
      </PageHeader>
      <div className="grid gap-5 xl:grid-cols-[1fr_22rem]">
        <Card
          title={monthName}
          actions={
            <span className="flex gap-2 text-sm">
              <Link className="adm-link" href={`/admin/editorial-calendar?month=${prev}`}>← Previous</Link>
              <Link className="adm-link" href="/admin/editorial-calendar">This month</Link>
              <Link className="adm-link" href={`/admin/editorial-calendar?month=${next}`}>Next →</Link>
            </span>
          }
        >
          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-mist bg-mist text-xs">
            {DOW.map((d) => <div key={d} className="bg-ivory px-2 py-1.5 font-semibold text-stone">{d}</div>)}
            {days.map((d, i) => {
              const fests = d ? c.festivals.filter((f) => f.starts_on <= d && f.ends_on >= d) : [];
              const arts = d ? c.articles.filter((a) => a.day === d) : [];
              return (
                <div key={i} className={`min-h-24 bg-white p-1.5 ${d === today ? "ring-2 ring-inset ring-gold" : ""} ${d ? "" : "bg-ivory/50"}`}>
                  {d && <p className="mb-1 font-semibold text-stone">{Number(d.slice(8))}</p>}
                  {fests.map((f) => (
                    <Link key={f.id} href="/admin/festivals" title={`${f.name_en} (${f.starts_on} → ${f.ends_on}) · ${f.verification_status}`}
                      className={`mb-1 block truncate rounded px-1.5 py-0.5 ${f.verification_status === "verified" ? "bg-gold/25 text-charcoal" : "border border-dashed border-gold text-stone"}`}>
                      {f.starts_on === d ? "" : "… "}{f.name_en}
                    </Link>
                  ))}
                  {arts.map((a) => (
                    <Link key={a.id} href="/admin/articles" title={`${a.title_en} · ${a.status}`}
                      className={`mb-1 block truncate rounded px-1.5 py-0.5 ${a.status === "published" ? "bg-emerald/15 text-forest" : "bg-forest text-ivory"}`}>
                      {a.title_en || a.slug}
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
          <ul className="mt-3 flex flex-wrap gap-4 text-xs text-stone">
            <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-5 rounded bg-gold/25" /> Verified festival</li>
            <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-5 rounded border border-dashed border-gold" /> Festival awaiting verification</li>
            <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-5 rounded bg-forest" /> Article scheduled</li>
            <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-5 rounded bg-emerald/15" /> Article published</li>
          </ul>
        </Card>

        <div className="space-y-5">
          <Card title="Write next">
            <p className="mb-3 text-xs text-stone">Verified festivals in the next 90 days with no article yet.</p>
            <ul className="space-y-2 text-sm">
              {c.opportunities.map((o) => (
                <li key={o.id}>
                  <strong>{o.name_en}</strong>
                  <span className="block text-xs text-stone">{formatDate(o.starts_on)}{o.temple ? ` · ${o.temple}` : ""}</span>
                </li>
              ))}
              {c.opportunities.length === 0 && <li className="text-stone">Nothing due. Verified festivals appear here as they approach.</li>}
            </ul>
            <Link href="/admin/ai-studio" className="adm-btn adm-btn-secondary mt-4">Start a draft</Link>
          </Card>
          <Card title="Articles in progress">
            <ul className="space-y-2 text-sm">
              {c.pendingArticles.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2">
                  <Link href="/admin/articles" className="adm-link">{a.title_en || a.slug}</Link>
                  <StatusBadge status={a.status} />
                </li>
              ))}
              {c.pendingArticles.length === 0 && <li className="text-stone">No drafts.</li>}
            </ul>
          </Card>
          <Card title="Needs verification">
            <p className="adm-eyebrow mb-1">Festivals</p>
            <ul className="mb-3 space-y-1 text-sm">
              {c.unverifiedFestivals.map((f) => <li key={f.id}>{f.name_en} <span className="text-xs text-stone">{formatDate(f.starts_on)}</span></li>)}
              {c.unverifiedFestivals.length === 0 && <li className="text-stone">None.</li>}
            </ul>
            <p className="adm-eyebrow mb-1">Temples</p>
            <ul className="space-y-1 text-sm">
              {c.unverifiedTemples.map((t) => <li key={t.id}>{t.name_en}</li>)}
              {c.unverifiedTemples.length === 0 && <li className="text-stone">None.</li>}
            </ul>
            <p className="mt-3 text-xs text-stone"><Badge>Unverified</Badge> records stay off the public site until an administrator checks them under Temples or Festival Calendar.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
