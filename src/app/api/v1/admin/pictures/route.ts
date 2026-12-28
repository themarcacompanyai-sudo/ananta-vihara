import { adminRoute } from "@/server/admin-route";
import { AppError } from "@/server/errors";
import { ok } from "@/server/http";
import { uploadMedia } from "@/server/services/admin-extras";

/** Uploads a picture for the website. multipart/form-data: file and an optional description. It joins the media library. */
export const POST = adminRoute("website.manage", async (req, { actor }) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File) || !file.size) throw new AppError("no_file", "Choose a picture.", 422);
  const typed = String(form.get("alt") ?? "").trim().slice(0, 200);
  const { url } = await uploadMedia(file, { alt_en: typed.length >= 3 ? typed : "Website picture", alt_ta: "", credit: "", tags: [] }, actor);
  return ok({ url }, { status: 201 });
});
