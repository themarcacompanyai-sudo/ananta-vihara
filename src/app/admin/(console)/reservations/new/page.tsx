import { requireStaffPage } from "@/server/auth/session";
import { listAllRooms } from "@/server/services/rooms";
import { todayIST, addDays } from "@/lib/dates";
import { ApiForm } from "@/components/admin/ApiForm";
import { Card, Field, Notice, PageHeader } from "@/components/admin/ui";

export const metadata = { title: "New reservation" };

export default async function NewReservation({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireStaffPage("bookings.manage");
  const sp = await searchParams;
  const rooms = await listAllRooms();
  const today = todayIST();
  return (
    <>
      <PageHeader eyebrow="Reservations" title="New reservation">
        For phone, WhatsApp and walk-in guests. Availability and price are checked on the server exactly as for website bookings; overlapping stays are refused.
      </PageHeader>
      <Card className="max-w-3xl">
        <ApiForm action="/api/v1/admin/bookings" submitLabel="Create reservation" redirectTo="/admin/reservations/{id}" redirectField="id">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Accommodation">
              <select name="roomSlug" className="adm-input" defaultValue={sp.room ?? rooms[0]?.slug} required>
                {rooms.map((r) => (
                  <option key={r.id} value={r.slug}>
                    {r.name_en} {r.status !== "published" ? `(${r.status})` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Source">
              <select name="source" className="adm-input" defaultValue="walk_in">
                <option value="walk_in">Walk-in</option>
                <option value="phone">Phone</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="admin">Other (staff)</option>
              </select>
            </Field>
            <Field label="Check-in">
              <input type="date" name="checkIn" className="adm-input" defaultValue={sp.checkIn ?? today} required />
            </Field>
            <Field label="Check-out">
              <input type="date" name="checkOut" className="adm-input" defaultValue={sp.checkOut ?? addDays(today, 1)} required />
            </Field>
            <Field label="Adults">
              <input type="number" name="adults:number" min={1} max={20} defaultValue={2} className="adm-input" required />
            </Field>
            <Field label="Children">
              <input type="number" name="children:number" min={0} max={20} defaultValue={0} className="adm-input" />
            </Field>
            <Field label="Guest full name">
              <input name="fullName" className="adm-input" required minLength={2} />
            </Field>
            <Field label="Mobile">
              <input name="phone" type="tel" className="adm-input" />
            </Field>
            <Field label="Email" hint="Confirmation and invoice are emailed if provided.">
              <input name="email" type="email" className="adm-input" />
            </Field>
            <Field label="Status">
              <select name="status" className="adm-input" defaultValue="confirmed">
                <option value="confirmed">Confirmed</option>
                <option value="requested">Requested (tentative)</option>
              </select>
            </Field>
            <Field label="Special requests / notes" className="sm:col-span-2">
              <textarea name="specialRequests" className="adm-input" maxLength={1000} />
            </Field>
          </div>
          <Notice tone="grey">Record any payment taken on the reservation page after creating it.</Notice>
        </ApiForm>
      </Card>
    </>
  );
}
