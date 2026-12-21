import { requireStaffPage } from "@/server/auth/session";
import { getLiveCinematic, listCinematicVersions } from "@/server/services/cinematic";
import { listMedia } from "@/server/services/admin-extras";
import { integrations } from "@/server/env";
import { todayIST } from "@/lib/dates";
import { isAllowedImageSrc } from "@/lib/cinematic/schema";
import { Card, Notice, PageHeader } from "@/components/admin/ui";
import { MediaUpload } from "@/components/admin/MediaUpload";
import { CinematicMediaStudio, type LibraryImage } from "@/components/admin/CinematicMediaStudio";

export const metadata = { title: "Cinematic Media Studio" };

const UPLOAD_TAGS = ["property", "rooms", "temples", "festivals", "journal", "nature", "culture", "gallery"];

export default async function CinematicStudioPage() {
  const staff = await requireStaffPage("cinematic.manage");
  const [live, versions, media] = await Promise.all([getLiveCinematic({ fresh: true }), listCinematicVersions(), listMedia()]);
  // Only images the background may use: bundled files and this project's storage bucket.
  const library: LibraryImage[] = media
    .filter((m) => m.public_url && isAllowedImageSrc(m.public_url))
    .map((m) => ({ src: m.public_url!, label: m.alt_en || m.path, credit: m.credit, tags: m.tags }));
  const canUpload = staff.permissions.has("media.manage");

  return (
    <>
      <PageHeader eyebrow="Spiritual tourism" title="Cinematic Media Studio">
        The living background of the public website. Each scene is shown while its part of the site is on screen, and photographs crossfade as visitors
        scroll. Use only photographs the property owns or is licensed to use: every live image needs a rights confirmation before it can be published.
      </PageHeader>

      <CinematicMediaStudio initial={live} versions={versions} library={library} today={todayIST()} />

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <Card title="Upload a photograph">
          {!canUpload ? (
            <Notice tone="grey">Uploading needs the media library permission. Ask an administrator, or pick from the images already available.</Notice>
          ) : integrations.storage() ? (
            <>
              <p className="mb-4 text-sm text-stone">Uploaded images appear under “Media library” in the image picker above. The “gallery” tag also shows an image in the public gallery.</p>
              <MediaUpload tags={UPLOAD_TAGS} />
            </>
          ) : (
            <Notice tone="grey">
              Uploads need Supabase Storage (a public bucket named “media” and the service-role key on the server). Until then, use the bundled images, or add
              files that are already part of the site in the media library.
            </Notice>
          )}
        </Card>
        <Card title="What makes a good background">
          <ul className="list-disc space-y-2 pl-5 text-sm text-charcoal/85">
            <li>Desktop: landscape, at least 2400 px wide (3000 px or more for the hero). Phones: portrait, at least 1080 × 1920, or set a phone focal point.</li>
            <li>JPEG, PNG or WebP up to 8 MB. The site serves AVIF or WebP at the right size for each screen automatically.</li>
            <li>Headlines sit lower left. Set the focal point on what must stay in view, and keep busy detail away from the text.</li>
            <li>Small or soft files: add 6 px of blur or more. It hides the softness and also loads a lighter file.</li>
            <li>Credit the photographer. Replace generated artwork with real photographs of the property when you have them.</li>
            <li>Festivals: only real photographs of these festivals. Until there are some, the scene shows its lamplight atmosphere.</li>
            <li>Campaigns: dated photographs replace a scene’s regular photographs between their dates (India time), then the regular ones return.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
