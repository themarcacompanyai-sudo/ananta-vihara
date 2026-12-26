import { route } from "@/server/http";
import { notFound } from "@/server/errors";
import { getJourney } from "@/server/services/journey";
import { renderJourneyPdf } from "@/server/services/journey-pdf";

export const GET = route<{ token: string }>(
  async (_req, { params }) => {
    const saved = await getJourney((await params).token);
    if (!saved) throw notFound("Journey");
    const pdf = await renderJourneyPdf(saved);
    return new Response(Buffer.from(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="ananta-vihara-journey-${saved.code}.pdf"`, "Cache-Control": "private, no-store" },
    });
  },
  { rate: { bucket: "journey-pdf", limit: 20, windowSeconds: 600 } },
);
