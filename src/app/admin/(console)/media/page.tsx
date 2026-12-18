import { requireStaffPage } from "@/server/auth/session";
import { listMedia } from "@/server/services/admin-extras";
import { integrations } from "@/server/env";
import { ApiForm } from "@/components/admin/ApiForm";
import { MediaUpload, CopyUrl } from "@/components/admin/MediaUpload";
import { ActionButton } from "@/components/admin/ApiForm";
import { Badge, Card, Field, Notice, PageHeader } from "@/components/admin/ui";
import Link from "next/link";

export const metadata = { title: "Media library" };
const TAGS = ["gallery", "property", "rooms", "temples", "festivals", "journal", "nature", "culture"];

export default async function MediaPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireStaffPage("media.manage");
  const { tag } = await searchParams;
  const items = await listMedia(tag);
  const storage = integrations.storage();
  const tagBoxes = (selected: string[] = []) => (
    <fieldset>
      <legend className="adm-label mb-1">Tags</legend>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {TAGS.map((t) => (
          <label key={t} className="flex items-center gap-1 text-xs"><input type="checkbox" name="tags:multi" value={t} defaultChecked={selected.includes(t)} className="accent-emerald" />{t}</label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <>
      <PageHeader eyebrow="Spiritual tourism" title="Media library">
        Images tagged “gallery” appear in the website gallery. Use only photographs the property owns or has permission to use, and credit the photographer.
      </PageHeader>
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <nav className="mb-4 flex flex-wrap gap-2">
            <Link href="/admin/media" className={`adm-btn ${!tag ? "adm-btn-primary" : "adm-btn-secondary"}`}>All</Link>
            {TAGS.map((t) => <Link key={t} href={`/admin/media?tag=${t}`} className={`adm-btn ${tag === t ? "adm-btn-primary" : "adm-btn-secondary"}`}>{t}</Link>)}
          </nav>
          {items.length === 0 && <Card><p className="text-sm text-stone">No images{tag ? ` tagged ${tag}` : ""} yet.</p></Card>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((m) => (
              <Card key={m.id} pad={false}>
                {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary hosts; thumbnails only */}
                <img src={m.public_url ?? ""} alt={m.alt_en} loading="lazy" className="aspect-[4/3] w-full rounded-t-xl object-cover bg-cream" />
                <div className="space-y-2 p-3 text-xs">
                  <div className="flex flex-wrap gap-1">{m.tags.map((t) => <Badge key={t}>{t}</Badge>)}{m.bucket === "external" && <Badge tone="gold">linked</Badge>}</div>
                  <CopyUrl url={m.public_url ?? ""} />
                  <details>
                    <summary className="cursor-pointer text-stone">Edit details</summary>
                    <ApiForm action={`/api/v1/admin/media/${m.id}`} method="PUT" className="mt-2 !space-y-2">
                      <Field label="Alt text (English)"><input name="alt_en" defaultValue={m.alt_en} required className="adm-input py-1 text-xs" /></Field>
                      <Field label="Alt text (Tamil)"><input name="alt_ta" defaultValue={m.alt_ta} className="adm-input py-1 text-xs" lang="ta" /></Field>
                      <Field label="Credit"><input name="credit" defaultValue={m.credit} className="adm-input py-1 text-xs" /></Field>
                      {tagBoxes(m.tags)}
                    </ApiForm>
                    <div className="mt-2"><ActionButton action={`/api/v1/admin/media/${m.id}`} method="DELETE" label="Delete" variant="danger" confirm="Delete this image from the library?" /></div>
                  </details>
                </div>
              </Card>
            ))}
          </div>
        </div>
        <div className="space-y-5">
          <Card title="Upload">
            {storage ? (
              <MediaUpload tags={TAGS} />
            ) : (
              <Notice tone="grey">Uploads need Supabase Storage (a public bucket named “media” and the service-role key on the server). Until then, add images that are already part of the site below.</Notice>
            )}
          </Card>
          <Card title="Add an existing image">
            <ApiForm action="/api/v1/admin/media/link" submitLabel="Add to library" resetOnSuccess>
              <Field label="Path or URL" hint="/images/… or https://…"><input name="url" required className="adm-input" /></Field>
              <Field label="Alt text (English)"><input name="alt_en" required minLength={3} className="adm-input" /></Field>
              <Field label="Credit"><input name="credit" className="adm-input" /></Field>
              {tagBoxes()}
            </ApiForm>
          </Card>
        </div>
      </div>
    </>
  );
}
