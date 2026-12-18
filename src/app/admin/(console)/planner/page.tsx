import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { plannerAdmin } from "@/server/services/admin-extras";
import { integrations } from "@/server/env";
import { formatDate, formatDateTime } from "@/lib/dates";
import { ActionButton } from "@/components/admin/ApiForm";
import { Card, Notice, PageHeader, Stat, StatusBadge, Table } from "@/components/admin/ui";

export const metadata = { title: "Journey planner" };

export default async function PlannerAdmin() {
  await requireStaffPage("planner.manage");
  const d = await plannerAdmin();
  return (
    <>
      <PageHeader eyebrow="Spiritual tourism" title="Journey planner">
        Itineraries guests have saved, the pilgrimage circuits offered in the planner, and which temples people choose.
      </PageHeader>
      {!integrations.routing() && <div className="mb-5"><Notice>No routing provider is configured, so the planner shows straight-line distances without drive times (clearly labelled to guests). Add a Google Maps or Mapbox server key for real road routes.</Notice></div>}
      <div className="mb-5 grid gap-4 sm:grid-cols-4">
        <Stat label="Saved itineraries" value={d.stats.total} />
        <Stat label="Last 30 days" value={d.stats.last30} />
        <Stat label="Turned into enquiries" value={d.stats.with_enquiry} />
        <Stat label="Saved by signed-in guests" value={d.stats.with_account} />
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <Card title="Recent itineraries" className="xl:col-span-2" pad={false}>
          <Table head={["Created", "Trip", "Stops", "Routing", "Enquiry", ""]} empty="No itineraries saved yet.">
            {d.recent.map((i) => (
              <tr key={i.id}>
                <td className="whitespace-nowrap text-xs">{formatDateTime(i.created_at)}</td>
                <td>{i.title || "Untitled"}<p className="text-xs text-stone">{i.travel_date ? formatDate(i.travel_date) : "no date"} · {i.travellers} traveller{i.travellers > 1 ? "s" : ""} · {i.transport_mode.replace(/_/g, " ")}</p></td>
                <td>{i.stops}</td>
                <td className="text-xs">{i.routing_provider === "none" ? "straight-line" : i.routing_provider}</td>
                <td>{i.enquiry ? <StatusBadge status={i.enquiry} /> : "—"}</td>
                <td><a className="adm-link text-xs" href={`/journey-planner/i/${i.share_token}`} target="_blank" rel="noopener">Open</a></td>
              </tr>
            ))}
          </Table>
        </Card>
        <div className="space-y-5">
          <Card title="Circuits">
            <ul className="space-y-4 text-sm">
              {d.circuits.map((c) => (
                <li key={c.id}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium">{c.name_en}</p>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="text-xs text-stone">{c.stops.map((s) => s.name).join(" → ") || "No stops"}</p>
                  <div className="mt-1 [&_button]:px-2 [&_button]:py-0.5 [&_button]:text-xs">
                    {c.status === "published" ? (
                      <ActionButton action={`/api/v1/admin/circuits/${c.id}`} method="PATCH" body={{ status: "draft" }} label="Hide from planner" />
                    ) : (
                      <ActionButton action={`/api/v1/admin/circuits/${c.id}`} method="PATCH" body={{ status: "published" }} label="Offer in planner" variant="primary" />
                    )}
                  </div>
                </li>
              ))}
              {d.circuits.length === 0 && <li className="text-stone">No circuits.</li>}
            </ul>
            <p className="mt-4 text-xs text-stone">Temples, their coordinates and circuits are edited under <Link className="adm-link" href="/admin/temples">Temples</Link>.</p>
          </Card>
          <Card title="Most-chosen temples">
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              {d.temples.map((t) => <li key={t.name_en}>{t.name_en} <span className="text-stone">({t.picks})</span></li>)}
              {d.temples.length === 0 && <li className="list-none text-stone">No data yet.</li>}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
