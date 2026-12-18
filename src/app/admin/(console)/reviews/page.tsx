import { requireStaffPage } from "@/server/auth/session";
import { listReviews } from "@/server/services/admin-extras";
import { formatDate, todayIST } from "@/lib/dates";
import { ActionButton, ApiForm } from "@/components/admin/ApiForm";
import { Badge, Card, Field, Notice, PageHeader, StatusBadge } from "@/components/admin/ui";

export const metadata = { title: "Reviews" };

export default async function ReviewsPage() {
  await requireStaffPage("reviews.manage");
  const reviews = await listReviews();
  return (
    <>
      <PageHeader eyebrow="Spiritual tourism" title="Guest reviews">
        Only real reviews: copied from a platform with a link to the original, or from a guest after a completed stay. Each must be verified before it can appear on the website.
      </PageHeader>
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {reviews.length === 0 && <Card><p className="text-sm text-stone">No reviews yet. The website hides the testimonials section until one is published.</p></Card>}
          {reviews.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{r.guest_name} {r.rating && <span className="text-gold" aria-label={`${r.rating} of 5`}>{"★".repeat(r.rating)}<span className="text-cream">{"★".repeat(5 - r.rating)}</span></span>}</p>
                  <p className="text-xs text-stone">
                    {r.source}{r.review_date && ` · ${formatDate(r.review_date)}`}{r.reference && ` · ${r.reference}`}
                    {r.source_url && <> · <a className="adm-link" href={r.source_url} target="_blank" rel="noopener noreferrer">original</a></>}
                  </p>
                </div>
                <span className="flex gap-1">
                  {r.is_demo && <Badge tone="gold">demo</Badge>}
                  {r.verified ? <Badge tone="green">verified</Badge> : <Badge>unverified</Badge>}
                  <StatusBadge status={r.status} />
                </span>
              </div>
              {r.title && <p className="mt-3 font-semibold">{r.title}</p>}
              <p className="mt-1 whitespace-pre-line text-sm">{r.body}</p>
              <div className="mt-3 flex flex-wrap gap-2 [&_button]:px-2 [&_button]:py-1 [&_button]:text-xs">
                {!r.verified && <ActionButton action={`/api/v1/admin/reviews/${r.id}`} method="PATCH" body={{ action: "verify" }} label="I checked the source: verify" confirm="Confirm you have checked this review against its original source." />}
                {r.verified && r.status !== "published" && <ActionButton action={`/api/v1/admin/reviews/${r.id}`} method="PATCH" body={{ action: "publish" }} label="Publish" variant="primary" />}
                {r.status === "published" && <ActionButton action={`/api/v1/admin/reviews/${r.id}`} method="PATCH" body={{ action: "unpublish" }} label="Unpublish" />}
                {r.status !== "rejected" && <ActionButton action={`/api/v1/admin/reviews/${r.id}`} method="PATCH" body={{ action: "reject" }} label="Reject" variant="danger" />}
              </div>
            </Card>
          ))}
        </div>
        <Card title="Add a review">
          <div className="mb-4"><Notice tone="grey">Copy the guest&apos;s words exactly. Do not edit, combine or write reviews.</Notice></div>
          <ApiForm action="/api/v1/admin/reviews" submitLabel="Add for verification" resetOnSuccess>
            <Field label="Guest name (as shown on the source)"><input name="guest_name" required className="adm-input" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Source">
                <select name="source" className="adm-input">
                  <option value="google">Google</option>
                  <option value="airbnb">Airbnb</option>
                  <option value="direct">Direct from guest</option>
                  <option value="other">Other</option>
                </select>
              </Field>
              <Field label="Rating" hint="Blank if none"><input type="number" name="rating" min={1} max={5} className="adm-input" /></Field>
              <Field label="Review date"><input type="date" name="review_date" max={todayIST()} required className="adm-input" /></Field>
              <Field label="Reservation ref" hint="Required for direct"><input name="booking_reference" className="adm-input uppercase" /></Field>
            </div>
            <Field label="Link to original"><input name="source_url" type="url" className="adm-input" /></Field>
            <Field label="Title"><input name="title" className="adm-input" /></Field>
            <Field label="Review text"><textarea name="body" required minLength={10} rows={5} className="adm-input" /></Field>
          </ApiForm>
        </Card>
      </div>
    </>
  );
}
