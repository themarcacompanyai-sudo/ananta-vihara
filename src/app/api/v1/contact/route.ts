import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { q1 } from "@/server/db";
import { isIsoDate } from "@/lib/dates";
import { getSettings } from "@/server/services/settings";
import { escapeHtml, sendEmail } from "@/server/notify";
import { getSavedPlan } from "@/server/services/planner";

const schema = z
  .object({
    kind: z.enum(["general", "itinerary", "festival", "group"]).default("general"),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().email().max(200).optional().or(z.literal("").transform(() => undefined)),
    phone: z.string().trim().regex(/^\+?[0-9 ()-]{8,20}$/).optional().or(z.literal("").transform(() => undefined)),
    message: z.string().trim().max(3000).default(""),
    checkIn: z.string().refine(isIsoDate).optional().or(z.literal("").transform(() => undefined)),
    checkOut: z.string().refine(isIsoDate).optional().or(z.literal("").transform(() => undefined)),
    guests: z.coerce.number().int().min(1).max(50).optional(),
    itineraryToken: z.string().max(64).optional(),
    website: z.string().max(0).optional(), // honeypot
  })
  .refine((v) => v.email || v.phone, { message: "Please give an email or a phone number", path: ["email"] });

export const POST = route(
  async (req) => {
    const v = await body(req, schema);
    const itinerary = v.itineraryToken ? await getSavedPlan(v.itineraryToken) : null;
    const row = await q1<{ id: string }>(
      `insert into contact_enquiries (kind, name, email, phone, message, check_in, check_out, guests, itinerary_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [itinerary ? "itinerary" : v.kind, v.name, v.email ?? null, v.phone ?? null, v.message, v.checkIn ?? null, v.checkOut ?? null, v.guests ?? null, itinerary?.id ?? null],
    );
    const s = await getSettings();
    const to = s.contact.bookings_email || s.contact.email;
    if (to) {
      const lines = [
        `Name: ${v.name}`,
        `Email: ${v.email ?? "—"}`,
        `Phone: ${v.phone ?? "—"}`,
        v.checkIn ? `Dates: ${v.checkIn} → ${v.checkOut ?? "?"}` : "",
        v.guests ? `Guests: ${v.guests}` : "",
        itinerary ? `Itinerary: ${itinerary.plan.stops.filter((x) => x.kind === "temple").map((x) => x.label).join(" → ")}` : "",
        "",
        v.message,
      ].filter((l) => l !== "");
      await sendEmail("staff_enquiry", { to, subject: `New ${itinerary ? "itinerary " : ""}enquiry from ${v.name}`, text: lines.join("\n"), html: `<pre style="font-family:inherit">${escapeHtml(lines.join("\n"))}</pre>` });
    }
    return ok({ id: row!.id }, { status: 201 });
  },
  { rate: { bucket: "contact", limit: 5, windowSeconds: 600 }, sameOrigin: true },
);
