import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/server/auth/session";
import { getRoomById } from "@/server/services/rooms";
import { ActionButton, ApiForm } from "@/components/admin/ApiForm";
import { RoomForm } from "@/components/admin/RoomForm";
import { Badge, Card, Field, Notice, PageHeader, StatusBadge } from "@/components/admin/ui";

export const metadata = { title: "Edit accommodation" };

export default async function EditRoom({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaffPage("rooms.view");
  const { id } = await params;
  const room = /^[0-9a-f-]{36}$/i.test(id) ? await getRoomById(id) : null;
  if (!room || (room as { deleted_at?: unknown }).deleted_at) notFound();
  const manage = staff.permissions.has("rooms.manage");
  const api = `/api/v1/admin/rooms/${room.id}`;
  return (
    <>
      <PageHeader
        eyebrow="Accommodation"
        title={room.name_en}
        actions={
          <>
            {manage && room.status !== "published" && <ActionButton action={api} method="PATCH" body={{ status: "published" }} label="Publish" variant="primary" />}
            {manage && room.status === "published" && <ActionButton action={api} method="PATCH" body={{ status: "draft" }} label="Unpublish" />}
            {manage && room.status !== "archived" && <ActionButton action={api} method="PATCH" body={{ status: "archived" }} label="Archive" confirm="Archive this accommodation? It disappears from the website." />}
            <Link href="/admin/accommodation" className="adm-btn adm-btn-secondary">All accommodation</Link>
          </>
        }
      >
        <span className="inline-flex items-center gap-2">
          <StatusBadge status={room.status} /> {room.is_demo && <Badge tone="gold">demo record</Badge>}
          <span>{room.unit_count} active unit{room.unit_count === 1 ? "" : "s"} · <Link className="adm-link" href="/admin/inventory">manage units, rates & blocks</Link></span>
        </span>
      </PageHeader>
      {room.unit_count === 0 && <div className="mb-5"><Notice tone="red">No active units: this accommodation cannot be booked until one is added in Room Inventory.</Notice></div>}
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Card title="Details">{manage ? <RoomForm room={room} /> : <p className="text-sm">{room.summary_en}</p>}</Card>
        </div>
        <div className="space-y-5">
          <Card title="Images">
            <ul className="space-y-3">
              {room.images.map((img, i) => (
                <li key={img.id} className="flex gap-3">
                  <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded bg-cream">
                    <Image src={img.url} alt={img.alt_en} fill sizes="96px" unoptimized className="object-cover" />
                  </div>
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="truncate">{img.alt_en}</p>
                    {img.is_cover && <Badge tone="gold">cover</Badge>}
                    {manage && (
                      <div className="mt-1 flex flex-wrap gap-1 [&_button]:px-2 [&_button]:py-1 [&_button]:text-xs">
                        {!img.is_cover && <ActionButton action={`${api}/images/${img.id}`} method="PATCH" body={{ is_cover: true }} label="Make cover" />}
                        {i > 0 && <ActionButton action={`${api}/images/${img.id}`} method="PATCH" body={{ move: "up" }} label="↑" />}
                        {i < room.images.length - 1 && <ActionButton action={`${api}/images/${img.id}`} method="PATCH" body={{ move: "down" }} label="↓" />}
                        <ActionButton action={`${api}/images/${img.id}`} method="DELETE" label="Remove" variant="danger" confirm="Remove this image from the gallery?" />
                      </div>
                    )}
                  </div>
                </li>
              ))}
              {room.images.length === 0 && <li className="text-sm text-stone">No images yet.</li>}
            </ul>
            {manage && (
              <details className="mt-4 border-t border-cream pt-4">
                <summary className="cursor-pointer text-sm font-medium">Add image</summary>
                <ApiForm action={`${api}/images`} submitLabel="Add image" className="mt-3" resetOnSuccess>
                  <Field label="Image URL" hint="A path from the Media Library (/images/…) or an https URL">
                    <input name="url" required className="adm-input" />
                  </Field>
                  <Field label="Alt text (English)" hint="Describe what is in the photo">
                    <input name="alt_en" required minLength={3} className="adm-input" />
                  </Field>
                  <Field label="Alt text (Tamil)"><input name="alt_ta" className="adm-input" lang="ta" /></Field>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_cover:bool" className="accent-emerald" /> Use as cover</label>
                </ApiForm>
              </details>
            )}
          </Card>
          {manage && (
            <Card title="Delete">
              <p className="mb-3 text-sm text-stone">Refused while there are current or upcoming reservations. Past reservations keep their history.</p>
              <ActionButton action={api} method="DELETE" label="Delete accommodation" variant="danger" confirm="Delete this accommodation and retire its units? This cannot be undone from the dashboard." redirectTo="/admin/accommodation" />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
