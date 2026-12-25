import { requireStaffPage } from "@/server/auth/session";
import { listSettingRows } from "@/server/services/admin-settings";
import { getSettings } from "@/server/services/settings";
import { env, integrations } from "@/server/env";
import { formatDateTime } from "@/lib/dates";
import { ApiForm } from "@/components/admin/ApiForm";
import { Badge, Card, Field, Notice, PageHeader } from "@/components/admin/ui";

export const metadata = { title: "Website settings" };

export default async function SettingsPage() {
  await requireStaffPage("settings.manage");
  const [s, rows] = await Promise.all([getSettings(), listSettingRows()]);
  const meta = new Map(rows.map((r) => [r.key, r]));
  const api = (k: string) => `/api/v1/admin/settings/${k}`;
  const updated = (k: string) => {
    const r = meta.get(k as never);
    return r ? <p className="text-xs text-stone">{r.description} · last changed {formatDateTime(r.updated_at)}{r.updated_by_email ? ` by ${r.updated_by_email}` : ""}</p> : null;
  };
  const yes = (b: boolean) => (b ? <Badge tone="green">connected</Badge> : <Badge>not configured</Badge>);
  return (
    <>
      <PageHeader eyebrow="Business" title="Website settings">
        These values drive pricing, checkout and the public site. Every change is validated and recorded in the audit log.
      </PageHeader>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Payments & pricing">
          {updated("payment")}
          <ApiForm action={api("payment")} method="PUT" className="mt-4">
            <input type="hidden" name="currency" value="INR" />
            <Field label="How guests pay">
              <select name="mode" defaultValue={s.payment.mode} className="adm-input">
                <option value="online_advance">Online advance, balance at property</option>
                <option value="online_full">Full amount online</option>
                <option value="pay_at_property">Pay at property (reservation request)</option>
                <option value="manual">Manual confirmation by staff</option>
              </select>
            </Field>
            <Field label="Advance (%)" hint="Used only with online advance"><input type="number" name="advance_percent:number" min={1} max={100} defaultValue={s.payment.advance_percent} className="adm-input" /></Field>
          </ApiForm>
          <hr className="my-5 border-cream" />
          {updated("tax")}
          <ApiForm action={api("tax")} method="PUT" className="mt-4">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Label"><input name="label" defaultValue={s.tax.label} className="adm-input" /></Field>
              <Field label="Rate (%)"><input type="number" step="0.01" name="percent:number" min={0} max={28} defaultValue={s.tax.percent} className="adm-input" /></Field>
              <Field label="GSTIN"><input name="gstin" defaultValue={s.tax.gstin ?? ""} className="adm-input uppercase" /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled:bool" defaultChecked={s.tax.enabled} className="accent-emerald" /> Charge tax on room tariff</label>
          </ApiForm>
        </Card>

        <Card title="Booking rules & cancellation">
          {updated("booking")}
          <ApiForm action={api("booking")} method="PUT" className="mt-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="Check-in time"><input type="time" name="check_in_time" defaultValue={s.booking.check_in_time} className="adm-input" /></Field>
              <Field label="Check-out time"><input type="time" name="check_out_time" defaultValue={s.booking.check_out_time} className="adm-input" /></Field>
              <Field label="Payment hold (min)"><input type="number" name="hold_minutes:number" min={5} max={60} defaultValue={s.booking.hold_minutes} className="adm-input" /></Field>
              <Field label="Max nights"><input type="number" name="max_nights:number" min={1} max={90} defaultValue={s.booking.max_nights} className="adm-input" /></Field>
              <Field label="Book up to (days ahead)"><input type="number" name="max_advance_days:number" min={7} max={730} defaultValue={s.booking.max_advance_days} className="adm-input" /></Field>
              <Field label="Minimum notice (hours)"><input type="number" name="min_lead_hours:number" min={0} max={168} defaultValue={s.booking.min_lead_hours} className="adm-input" /></Field>
            </div>
          </ApiForm>
          <hr className="my-5 border-cream" />
          {updated("cancellation")}
          <ApiForm action={api("cancellation")} method="PUT" className="mt-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Free cancellation until (hours before check-in)"><input type="number" name="free_cancellation_hours:number" min={0} max={720} defaultValue={s.cancellation.free_cancellation_hours} className="adm-input" /></Field>
              <Field label="Refund after that (%)"><input type="number" name="refund_percent_within_window:number" min={0} max={100} defaultValue={s.cancellation.refund_percent_within_window} className="adm-input" /></Field>
            </div>
            <Field label="Policy summary (English)"><textarea name="summary_en" rows={3} defaultValue={s.cancellation.summary_en} className="adm-input" /></Field>
            <Field label="Policy summary (Tamil)"><textarea name="summary_ta" rows={3} defaultValue={s.cancellation.summary_ta} className="adm-input" lang="ta" /></Field>
          </ApiForm>
        </Card>

        <Card title="Property & location">
          {updated("property")}
          {!s.property.coordinates_verified && <div className="mt-3"><Notice>Coordinates are not verified, so temple distances and maps are hidden. Enter the property&apos;s exact coordinates (from Google Maps) and tick “verified”.</Notice></div>}
          <ApiForm action={api("property")} method="PUT" className="mt-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name"><input name="name" defaultValue={s.property.name} className="adm-input" /></Field>
              <Field label="Tagline"><input name="tagline_en" defaultValue={s.property.tagline_en} className="adm-input" /></Field>
            </div>
            <Field label="Address"><input name="address_line" defaultValue={s.property.address_line} className="adm-input" /></Field>
            <div className="grid grid-cols-4 gap-3">
              <Field label="Locality"><input name="locality" defaultValue={s.property.locality} className="adm-input" /></Field>
              <Field label="State"><input name="region" defaultValue={s.property.region} className="adm-input" /></Field>
              <Field label="PIN"><input name="postal_code" defaultValue={s.property.postal_code} className="adm-input" /></Field>
              <Field label="Country"><input name="country" defaultValue={s.property.country} maxLength={2} className="adm-input uppercase" /></Field>
              <Field label="Latitude"><input type="number" step="any" name="latitude:number" defaultValue={s.property.latitude ?? undefined} className="adm-input" /></Field>
              <Field label="Longitude"><input type="number" step="any" name="longitude:number" defaultValue={s.property.longitude ?? undefined} className="adm-input" /></Field>
              <Field label="Google Maps link" className="col-span-2"><input name="google_maps_url" defaultValue={s.property.google_maps_url} className="adm-input" /></Field>
            </div>
            <input type="hidden" name="google_place_id" value={s.property.google_place_id} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="coordinates_verified:bool" defaultChecked={s.property.coordinates_verified} className="accent-emerald" /> Coordinates checked against the actual property location</label>
          </ApiForm>
        </Card>

        <Card title="Contact & social">
          {updated("contact")}
          <ApiForm action={api("contact")} method="PUT" className="mt-4">
            <Field label="Phone numbers" hint="One per line"><textarea name="phones:lines" rows={2} defaultValue={s.contact.phones.join("\n")} className="adm-input" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="WhatsApp number"><input name="whatsapp" defaultValue={s.contact.whatsapp} className="adm-input" /></Field>
              <Field label="WhatsApp link"><input name="whatsapp_url" defaultValue={s.contact.whatsapp_url} className="adm-input" /></Field>
              <Field label="Public email"><input type="email" name="email" defaultValue={s.contact.email} className="adm-input" /></Field>
              <Field label="Bookings email" hint="Receives staff alerts"><input type="email" name="bookings_email" defaultValue={s.contact.bookings_email} className="adm-input" /></Field>
            </div>
          </ApiForm>
          <hr className="my-5 border-cream" />
          <ApiForm action={api("social")} method="PUT">
            <div className="grid grid-cols-2 gap-3">
              {(["facebook", "instagram", "youtube", "tripadvisor"] as const).map((k) => (
                <Field key={k} label={k[0].toUpperCase() + k.slice(1)}><input name={k} defaultValue={s.social[k] ?? ""} className="adm-input" /></Field>
              ))}
            </div>
          </ApiForm>
        </Card>

        <Card title="House rules">
          {updated("house_rules")}
          <ApiForm action={api("house_rules")} method="PUT" className="mt-4">
            <div className="grid gap-3 lg:grid-cols-2">
              <Field label="English" hint="One rule per line"><textarea name="items_en:lines" rows={6} defaultValue={s.house_rules.items_en.join("\n")} className="adm-input" /></Field>
              <Field label="Tamil" hint="One rule per line"><textarea name="items_ta:lines" rows={6} defaultValue={s.house_rules.items_ta.join("\n")} className="adm-input" lang="ta" /></Field>
            </div>
          </ApiForm>
        </Card>

        <Card title="Invoices & features">
          <ApiForm action={api("invoice")} method="PUT">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Number prefix"><input name="prefix" defaultValue={s.invoice.prefix} className="adm-input uppercase" /></Field>
              <Field label="Legal name" className="col-span-2"><input name="legal_name" defaultValue={s.invoice.legal_name} className="adm-input" /></Field>
            </div>
            <Field label="Footer note"><input name="footer_note" defaultValue={s.invoice.footer_note} className="adm-input" /></Field>
          </ApiForm>
          <hr className="my-5 border-cream" />
          <ApiForm action={api("features")} method="PUT">
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["ai_concierge", "AI concierge on the website"],
                  ["journey_planner", "Journey planner"],
                  ["guest_accounts", "Guest accounts"],
                  ["whatsapp_notifications", "WhatsApp confirmations"],
                  ["show_demo_content", "Show demo content (development only)"],
                ] as const
              ).map(([k, l]) => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name={`${k}:bool`} defaultChecked={s.features[k]} disabled={k === "show_demo_content" && env().APP_ENV === "production"} className="accent-emerald" /> {l}
                </label>
              ))}
            </div>
          </ApiForm>
        </Card>

        <Card title="Integrations" className="xl:col-span-2">
          <p className="mb-3 text-sm text-stone">Credentials are set as environment variables on the server (see DEPLOYMENT_GUIDE.md). They are never stored in the database or shown here.</p>
          <dl className="grid gap-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
            <div><dt className="adm-label">Razorpay payments</dt><dd>{yes(integrations.razorpay())}</dd></div>
            <div><dt className="adm-label">Razorpay webhooks</dt><dd>{yes(integrations.razorpayWebhook())}</dd></div>
            <div><dt className="adm-label">Email (Resend)</dt><dd>{yes(integrations.email())}</dd></div>
            <div><dt className="adm-label">WhatsApp Business</dt><dd>{yes(integrations.whatsapp())}</dd></div>
            <div><dt className="adm-label">AI (Claude)</dt><dd>{yes(integrations.ai())}</dd></div>
            <div><dt className="adm-label">Routing / maps</dt><dd>{yes(integrations.routing())}</dd></div>
            <div><dt className="adm-label">Supabase Auth</dt><dd>{yes(integrations.supabaseAuth())}</dd></div>
            <div><dt className="adm-label">Supabase Storage</dt><dd>{yes(integrations.storage())}</dd></div>
          </dl>
        </Card>
      </div>
    </>
  );
}
