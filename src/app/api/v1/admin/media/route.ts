import { adminRoute } from "@/server/admin-route";
import { ok } from "@/server/http";
import { AppError } from "@/server/errors";
import { listMedia, mediaMetaSchema, uploadMedia } from "@/server/services/admin-extras";

export const GET = adminRoute("media.manage", async (req) => ok(await listMedia(req.nextUrl.searchParams.get("tag") ?? undefined)), { write: false });

/** multipart/form-data: file, alt_en, alt_ta, credit, tags (repeated). */
export const POST = adminRoute("media.manage", async (req, { actor }) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File) || file.size === 0) throw new AppError("no_file", "Choose an image to upload.", 422);
  const meta = mediaMetaSchema.safeParse({ alt_en: form.get("alt_en"), alt_ta: form.get("alt_ta") ?? "", credit: form.get("credit") ?? "", tags: form.getAll("tags") });
  if (!meta.success) throw new AppError("validation_error", meta.error.issues[0].message, 422, meta.error.issues);
  return ok(await uploadMedia(file, meta.data, actor), { status: 201 });
});
