import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { inventoryOverview } from "@/server/services/inventory";
import { addDays, formatDate, todayIST } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { ActionButton, ApiForm } from "@/components/admin/ApiForm";
import { Badge, Card, Field, PageHeader, StatusBadge, Table } from "@/components/admin/ui";

export const metadata = { title: "Room inventory" };

export default async function InventoryPage() {
  const staff = await requireStaffPage("rooms.view");
  const { rooms, units, blocks, rates } = await inventoryOverview();
  const can = (p: Parameters<typeof staff.permissions.has>[0]) => staff.permissions.has(p);
  const roomName = new Map(rooms.map((r) => [r.id, r.name_en]));
  const today = todayIST();
  const activeUnits = units.filter((u) => u.status !== "retired");

  return (
    <>
      <PageHeader eyebrow="Operations" title="Room inventory">
        Physical units are what get booked: each reservation is pinned to one unit, and the database refuses any overlap. Blocks and maintenance use the same rule, so they can never be placed over a guest&apos;s stay.
      </PageHeader>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Units" actions={<Link className="adm-link text-sm" href="/admin/calendar">Open calendar</Link>}>
          {rooms.map((r) => {
            const list = units.filter((u) => u.room_id === r.id);
            return (
              <div key={r.id} className="mb-5 last:mb-0">
                <p className="mb-2 flex items-center gap-2 font-medium text-forest">
                  {r.name_en} <StatusBadge status={r.status} />
                </p>
                <ul className="divide-y divide-cream rounded-lg border border-cream">
                  {list.map((u) => (
                    <li key={u.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                      <span className="w-24 font-mono font-medium">{u.code}</span>
                      <span className="flex-1 text-stone">
                        {u.label || "—"}
                        {u.next_stay && <span className="block text-xs">Next stay {formatDate(u.next_stay)}</span>}
                      </span>
                      <StatusBadge status={u.status} />
                      {can("rooms.manage") && u.status !== "retired" && (
                        <span className="flex gap-1 [&_button]:px-2 [&_button]:py-1 [&_button]:text-xs">
                          {u.status === "active" ? (
                            <ActionButton action={`/api/v1/admin/units/${u.id}`} method="PATCH" body={{ status: "maintenance" }} label="Out of service" confirm={`Take ${u.code} out of service? It stops being sold for new dates; existing stays are kept.`} />
                          ) : (
                            <ActionButton action={`/api/v1/admin/units/${u.id}`} method="PATCH" body={{ status: "active" }} label="Return to service" />
                          )}
                          <ActionButton action={`/api/v1/admin/units/${u.id}`} method="PATCH" body={{ status: "retired" }} label="Retire" variant="danger" confirm={`Retire ${u.code} permanently?`} />
                        </span>
                      )}
                    </li>
                  ))}
                  {list.length === 0 && <li className="px-3 py-2 text-sm text-red-800">No units: cannot be booked.</li>}
                </ul>
              </div>
            );
          })}
          {can("rooms.manage") && rooms.length > 0 && (
            <details className="mt-4 border-t border-cream pt-4">
              <summary className="cursor-pointer text-sm font-medium">Add a unit</summary>
              <ApiForm action="/api/v1/admin/units" submitLabel="Add unit" className="mt-3" resetOnSuccess>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Accommodation">
                    <select name="room_id" className="adm-input">{rooms.map((r) => <option key={r.id} value={r.id}>{r.name_en}</option>)}</select>
                  </Field>
                  <Field label="Unit code" hint="e.g. GF-101"><input name="code" required pattern="[A-Za-z0-9-]{1,20}" className="adm-input font-mono uppercase" /></Field>
                  <Field label="Label"><input name="label" placeholder="Ground floor, garden side" className="adm-input" /></Field>
                </div>
              </ApiForm>
            </details>
          )}
        </Card>

        <div className="space-y-5">
          <Card title="Blocks & maintenance">
            <div id="blocks" />
            <Table head={["Unit", "Dates", "Type", ""]} empty="No current or upcoming blocks.">
              {blocks.map((b) => (
                <tr key={b.id}>
                  <td className="whitespace-nowrap font-mono">{b.unit_code}</td>
                  <td className="whitespace-nowrap">{formatDate(b.starts_on)} → {formatDate(b.ends_on)}</td>
                  <td>
                    <Badge>{b.kind.replace(/_/g, " ")}</Badge>
                    <p className="text-xs text-stone">{b.reason}</p>
                  </td>
                  <td>{can("inventory.block") && <ActionButton action={`/api/v1/admin/blocks/${b.id}`} method="DELETE" label="Release" confirm="Release this block? The dates become sellable again." />}</td>
                </tr>
              ))}
            </Table>
            {can("inventory.block") && activeUnits.length > 0 && (
              <details className="mt-4 border-t border-cream pt-4">
                <summary className="cursor-pointer text-sm font-medium">Block a unit</summary>
                <ApiForm action="/api/v1/admin/blocks" submitLabel="Block dates" className="mt-3" resetOnSuccess>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Unit">
                      <select name="unit_id" className="adm-input">
                        {activeUnits.map((u) => <option key={u.id} value={u.id}>{u.code} · {roomName.get(u.room_id)}</option>)}
                      </select>
                    </Field>
                    <Field label="Type">
                      <select name="kind" className="adm-input">
                        <option value="maintenance">Maintenance</option>
                        <option value="owner_use">Owner use</option>
                        <option value="other">Other</option>
                      </select>
                    </Field>
                    <Field label="From"><input type="date" name="starts_on" min={today} defaultValue={today} required className="adm-input" /></Field>
                    <Field label="Until (check-out day)"><input type="date" name="ends_on" min={addDays(today, 1)} defaultValue={addDays(today, 1)} required className="adm-input" /></Field>
                    <Field label="Reason" className="sm:col-span-2"><input name="reason" required minLength={3} className="adm-input" /></Field>
                  </div>
                </ApiForm>
              </details>
            )}
          </Card>

          <Card title="Seasonal & special-date rates">
            <p className="mb-3 text-sm text-stone">Override the base nightly price for a date range. Where ranges overlap, the higher priority wins. Prices are always calculated on the server.</p>
            <Table head={["Accommodation", "Name", "Dates", "Per night", "Min", ""]} empty="No seasonal rates: base prices apply.">
              {rates.map((r) => (
                <tr key={r.id} className={r.active ? "" : "opacity-50"}>
                  <td>{roomName.get(r.room_id)}</td>
                  <td>{r.name}{r.priority > 0 && <span className="text-xs text-stone"> · p{r.priority}</span>}</td>
                  <td className="whitespace-nowrap">{formatDate(r.starts_on)} → {formatDate(r.ends_on)}</td>
                  <td className="tabular-nums">{formatINR(r.price_paise)}</td>
                  <td>{r.min_nights}</td>
                  <td>{can("rates.manage") && <ActionButton action={`/api/v1/admin/rates/${r.id}`} method="PATCH" body={{ active: !r.active }} label={r.active ? "Disable" : "Enable"} />}</td>
                </tr>
              ))}
            </Table>
            {can("rates.manage") && rooms.length > 0 && (
              <details className="mt-4 border-t border-cream pt-4">
                <summary className="cursor-pointer text-sm font-medium">Add a rate</summary>
                <ApiForm action="/api/v1/admin/rates" submitLabel="Add rate" className="mt-3" resetOnSuccess>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Accommodation">
                      <select name="room_id" className="adm-input">{rooms.map((r) => <option key={r.id} value={r.id}>{r.name_en}</option>)}</select>
                    </Field>
                    <Field label="Name" className="sm:col-span-2"><input name="name" required placeholder="e.g. Vaikunta Ekadasi" className="adm-input" /></Field>
                    <Field label="From"><input type="date" name="starts_on" required className="adm-input" /></Field>
                    <Field label="Until (exclusive)"><input type="date" name="ends_on" required className="adm-input" /></Field>
                    <Field label="Price / night (₹)"><input type="number" name="price_rupees:number" min={1} required className="adm-input" /></Field>
                    <Field label="Minimum nights"><input type="number" name="min_nights:number" min={1} max={30} defaultValue={1} className="adm-input" /></Field>
                    <Field label="Priority"><input type="number" name="priority:number" min={0} max={100} defaultValue={0} className="adm-input" /></Field>
                  </div>
                </ApiForm>
              </details>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
