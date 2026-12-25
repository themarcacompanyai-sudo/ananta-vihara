import { adminRoute } from "@/server/admin-route";
import { AppError } from "@/server/errors";
import { ok } from "@/server/http";
import { q1 } from "@/server/db";
import { uploadMedia } from "@/server/services/admin-extras";
import { addRoomImage } from "@/server/services/inventory";

/** Uploads a room photo. multipart/form-data: file, alt, and replace (a photo id) to swap an existing one. */
export const POST = adminRoute<{ id: string }>("rooms.manage", async (req, { actor, params }) => {
  const { id } = await params;
  const room = /^[0-9a-f-]{36}$/i.test(id) ? await q1<{ name_en: string }>(`select name_en from rooms where id = $1 and deleted_at is null`, [id]) : null;
  if (!room) throw new AppError("not_found", "Room not found", 404);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File) || !file.size) throw new AppError("no_file", "Choose a photo.", 422);
  const alt = String(form.get("alt") ?? "").trim().slice(0, 200) || `${room.name_en} at Ananta Vihara`;
  const { url } = await uploadMedia(file, { alt_en: alt, alt_ta: "", credit: "", tags: ["rooms"] }, actor);
  const replace = String(form.get("replace") ?? "");
  if (replace) {
    const row = await q1(`update room_images set url = $3 where id::text = $2 and room_id = $1 returning id`, [id, replace, url]);
    if (!row) throw new AppError("not_found", "Photo not found", 404);
    return ok({ url });
  }
  const first = !(await q1(`select 1 from room_images where room_id = $1 limit 1`, [id]));
  await addRoomImage(id, { url, alt_en: alt, alt_ta: "", is_cover: first }, actor);
  return ok({ url }, { status: 201 });
});
