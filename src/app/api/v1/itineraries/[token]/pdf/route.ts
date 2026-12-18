import { route } from "@/server/http";
import { notFound } from "@/server/errors";
import { getSavedPlan } from "@/server/services/planner";
import { renderItineraryPdf } from "@/server/services/itinerary-pdf";

export const GET = route<{ token: string }>(
  async (_req, { params }) => {
    const { token } = await params;
    const saved = await getSavedPlan(token);
    if (!saved) throw notFound("Itinerary");
    const pdf = await renderItineraryPdf(saved.plan);
    return new Response(Buffer.from(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="ananta-vihara-itinerary.pdf"`, "Cache-Control": "private, no-store" },
    });
  },
  { rate: { bucket: "itinerary-pdf", limit: 20, windowSeconds: 600 } },
);
