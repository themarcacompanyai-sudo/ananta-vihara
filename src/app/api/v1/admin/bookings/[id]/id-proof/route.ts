import { adminRoute } from "@/server/admin-route";
import { AppError } from "@/server/errors";
import { ok } from "@/server/http";
import { saveIdProof } from "@/server/services/id-proofs";

/** Staff attach a guest's ID. multipart/form-data: file, type, source ("staff" or "import"). */
export const POST = adminRoute<{ id: string }>("bookings.manage", async (req, { actor, params }) => {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("not_found", "Booking not found", 404);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File) || !file.size) throw new AppError("no_file", "Choose a photo or PDF of the ID.", 422);
  await saveIdProof(id, file, String(form.get("type") ?? "Other"), form.get("source") === "import" ? "import" : "staff", actor);
  return ok({ saved: true }, { status: 201 });
});
