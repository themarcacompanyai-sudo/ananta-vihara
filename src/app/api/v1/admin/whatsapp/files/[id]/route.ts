import { z } from "zod";
import { adminRoute } from "@/server/admin-route";
import { notFound } from "@/server/errors";
import { guestFile } from "@/server/services/whatsapp";

export const GET = adminRoute<{ id: string }>("automations.manage", async (_req, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) throw notFound("File");
  return guestFile(id.data);
}, { write: false });
