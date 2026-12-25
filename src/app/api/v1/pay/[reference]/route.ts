import { ok, route } from "@/server/http";
import { AppError } from "@/server/errors";
import { saveGuestDetails } from "@/server/services/guest-pay";

/** The guest's details and ID from their /pay page. The key in the form must match the booking. */
export const POST = route<{ reference: string }>(
  async (req, { params }) => {
    const { reference } = await params;
    const form = await req.formData().catch(() => null);
    if (!form) throw new AppError("bad_request", "The form could not be read.", 400);
    await saveGuestDetails(decodeURIComponent(reference), form);
    return ok({ saved: true });
  },
  { sameOrigin: true, rate: { bucket: "guest-pay", limit: 20, windowSeconds: 600 } },
);
