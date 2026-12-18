import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { guestFilterSchema, listGuests } from "@/server/services/admin-ops";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { Card, PageHeader, Pager, Table } from "@/components/admin/ui";

export const metadata = { title: "Guests" };

export default async function GuestsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const staff = await requireStaffPage("guests.view");
  const sp = await searchParams;
  const f = guestFilterSchema.parse(sp);
  const { rows, hasMore } = await listGuests(f);
  const finance = staff.permissions.has("payments.view");
  return (
    <>
      <PageHeader eyebrow="Operations" title="Guests">
        Guest profiles are created automatically from reservations and matched by email.
      </PageHeader>
      <form className="mb-5 flex gap-3">
        <input name="q" defaultValue={f.q} placeholder="Name, email, phone or city" className="adm-input w-80" aria-label="Search guests" />
        <button className="adm-btn adm-btn-secondary">Search</button>
        {f.q && <Link href="/admin/guests" className="self-center text-sm text-stone underline">Clear</Link>}
      </form>
      <Card pad={false}>
        <Table head={["Guest", "Contact", "Language", "Stays", "Upcoming", "Last stay", ...(finance ? ["Paid to date"] : [])]} empty="No guests found.">
          {rows.map((g) => (
            <tr key={g.id}>
              <td>
                <Link href={`/admin/guests/${g.id}`} className="adm-link font-medium">{g.full_name}</Link>
                {g.city && <p className="text-xs text-stone">{g.city}</p>}
              </td>
              <td className="text-xs">
                {g.phone && <p>{g.phone}</p>}
                {g.email && <p className="text-stone">{g.email}</p>}
              </td>
              <td>{g.preferred_language === "ta" ? "Tamil" : "English"}</td>
              <td>{g.stays}</td>
              <td>{g.upcoming || "—"}</td>
              <td className="whitespace-nowrap">{g.last_stay ? formatDate(g.last_stay) : "—"}</td>
              {finance && <td className="tabular-nums">{formatINR(g.spent_paise)}</td>}
            </tr>
          ))}
        </Table>
        <Pager page={f.page} hasMore={hasMore} base={`/admin/guests${f.q ? `?q=${encodeURIComponent(f.q)}` : ""}`} />
      </Card>
    </>
  );
}
