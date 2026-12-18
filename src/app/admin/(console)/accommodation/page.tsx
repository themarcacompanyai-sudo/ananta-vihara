import Link from "next/link";
import Image from "next/image";
import { requireStaffPage } from "@/server/auth/session";
import { coverImage, listAllRooms } from "@/server/services/rooms";
import { formatINR } from "@/lib/money";
import { ActionButton } from "@/components/admin/ApiForm";
import { Badge, Card, PageHeader, StatusBadge } from "@/components/admin/ui";

export const metadata = { title: "Accommodation" };

export default async function AccommodationAdmin() {
  const staff = await requireStaffPage("rooms.view");
  const rooms = await listAllRooms();
  const manage = staff.permissions.has("rooms.manage");
  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Accommodation"
        actions={manage && <Link href="/admin/accommodation/new" className="adm-btn adm-btn-primary">New accommodation</Link>}
      >
        What guests see on the website. Only published types with at least one active unit can be booked.
      </PageHeader>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {rooms.map((r) => {
          const img = coverImage(r);
          return (
            <Card key={r.id} pad={false}>
              <div className="relative aspect-[16/9] bg-cream">
                {img ? <Image src={img.url} alt={img.alt_en} fill sizes="400px" unoptimized className="object-cover" /> : <p className="grid h-full place-items-center text-sm text-stone">No images yet</p>}
              </div>
              <div className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="type-card text-forest">{r.name_en}</h2>
                    {r.name_ta && <p className="text-sm text-stone" lang="ta">{r.name_ta}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge status={r.status} />
                    {r.is_demo && <Badge tone="gold">demo</Badge>}
                  </div>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  <div><dt className="adm-label">From</dt><dd>{formatINR(r.base_price_paise)}</dd></div>
                  <div><dt className="adm-label">Sleeps</dt><dd>{r.max_occupancy}</dd></div>
                  <div><dt className="adm-label">Units</dt><dd className={r.unit_count === 0 ? "text-red-800" : ""}>{r.unit_count}</dd></div>
                </dl>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link href={`/admin/accommodation/${r.id}`} className="adm-btn adm-btn-secondary">{manage ? "Edit" : "View"}</Link>
                  {r.status === "published" && <a href={`/rooms/${r.slug}`} target="_blank" rel="noopener" className="adm-btn adm-btn-secondary">View on site</a>}
                  {manage && r.status !== "published" && <ActionButton action={`/api/v1/admin/rooms/${r.id}`} method="PATCH" body={{ status: "published" }} label="Publish" variant="primary" />}
                  {manage && r.status === "published" && <ActionButton action={`/api/v1/admin/rooms/${r.id}`} method="PATCH" body={{ status: "draft" }} label="Unpublish" confirm="Hide this accommodation from the website? Existing reservations are unaffected." />}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      {rooms.length === 0 && <Card><p className="text-sm text-stone">No accommodation yet.</p></Card>}
    </>
  );
}
