import type { Room } from "@/server/services/rooms";
import { AMENITY_LABELS } from "@/server/services/rooms";
import { ApiForm } from "./ApiForm";
import { Field } from "./ui";

/** Create / edit form for an accommodation type. English and Tamil side by side. */
export function RoomForm({ room }: { room?: Room }) {
  const r = room;
  const rupees = (p?: number) => (p == null ? undefined : p / 100);
  return (
    <ApiForm
      action={r ? `/api/v1/admin/rooms/${r.id}` : "/api/v1/admin/rooms"}
      method={r ? "PUT" : "POST"}
      submitLabel={r ? "Save changes" : "Create as draft"}
      redirectTo={r ? undefined : "/admin/accommodation/{id}"}
      redirectField={r ? undefined : "id"}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Name (English)" className="sm:col-span-2">
          <input name="name_en" defaultValue={r?.name_en} required minLength={2} className="adm-input" />
        </Field>
        <Field label="URL slug" hint="/rooms/<slug>">
          <input name="slug" defaultValue={r?.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" className="adm-input font-mono" />
        </Field>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <fieldset className="space-y-4 rounded-lg border border-cream p-4">
          <legend className="adm-eyebrow px-1">English</legend>
          <Field label="Summary"><textarea name="summary_en" defaultValue={r?.summary_en} rows={2} maxLength={400} className="adm-input" /></Field>
          <Field label="Description"><textarea name="description_en" defaultValue={r?.description_en} rows={6} maxLength={5000} className="adm-input" /></Field>
          <Field label="Bed configuration"><input name="bed_configuration_en" defaultValue={r?.bed_configuration_en} className="adm-input" /></Field>
        </fieldset>
        <fieldset className="space-y-4 rounded-lg border border-cream p-4" lang="ta">
          <legend className="adm-eyebrow px-1">தமிழ் · Tamil</legend>
          <Field label="Name"><input name="name_ta" defaultValue={r?.name_ta} className="adm-input" /></Field>
          <Field label="Summary"><textarea name="summary_ta" defaultValue={r?.summary_ta} rows={2} className="adm-input" /></Field>
          <Field label="Description"><textarea name="description_ta" defaultValue={r?.description_ta} rows={4} className="adm-input" /></Field>
          <Field label="Bed configuration"><input name="bed_configuration_ta" defaultValue={r?.bed_configuration_ta} className="adm-input" /></Field>
        </fieldset>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Max adults"><input type="number" name="max_adults:number" min={1} max={20} defaultValue={r?.max_adults ?? 2} required className="adm-input" /></Field>
        <Field label="Max children"><input type="number" name="max_children:number" min={0} max={20} defaultValue={r?.max_children ?? 0} className="adm-input" /></Field>
        <Field label="Max occupancy" hint="Total people"><input type="number" name="max_occupancy:number" min={1} max={30} defaultValue={r?.max_occupancy ?? 2} required className="adm-input" /></Field>
        <Field label="Included guests" hint="Covered by the base price"><input type="number" name="base_occupancy:number" min={1} max={30} defaultValue={r?.base_occupancy ?? 2} required className="adm-input" /></Field>
        <Field label="Base price / night (₹)"><input type="number" name="base_price_rupees:number" min={1} step="1" defaultValue={rupees(r?.base_price_paise)} required className="adm-input" /></Field>
        <Field label="Extra guest / night (₹)"><input type="number" name="extra_guest_price_rupees:number" min={0} step="1" defaultValue={rupees(r?.extra_guest_price_paise) ?? 0} className="adm-input" /></Field>
        <Field label="Size (sq ft)" hint="Leave blank if not measured"><input type="number" name="size_sqft:number" min={1} defaultValue={r?.size_sqft ?? undefined} className="adm-input" /></Field>
        <Field label="Display order"><input type="number" name="sort_order:number" min={0} defaultValue={r?.sort_order ?? 0} className="adm-input" /></Field>
      </div>
      <fieldset>
        <legend className="adm-label mb-2">Amenities (only what the property actually provides)</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {Object.entries(AMENITY_LABELS).map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="amenities:multi" value={k} defaultChecked={r?.amenities.includes(k)} className="accent-emerald" />
              {l.en}
            </label>
          ))}
        </div>
      </fieldset>
    </ApiForm>
  );
}
