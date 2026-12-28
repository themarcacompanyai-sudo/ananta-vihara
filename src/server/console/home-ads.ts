import "server-only";
import { z } from "zod";
import { isIsoDate, todayIST } from "@/lib/dates";
import { adState } from "@/lib/domain/home-ad";
import { q, q1 } from "../db";
import { notFound } from "../errors";
import { audit } from "../services/audit";
import { AD_COLUMNS, type HomeAd } from "../services/home-ads";
import { action } from "./action";
import { pictureUrl } from "./pictures";

export async function homeAdsBoard() {
  const today = todayIST();
  const ads = await q<HomeAd>(`select ${AD_COLUMNS} from home_ads order by updated_at desc limit 100`);
  return { today, ads: ads.map((a) => ({ ...a, state: adState(a, today) })) };
}
export type HomeAdsBoard = Awaited<ReturnType<typeof homeAdsBoard>>;

const line = (max: number) => z.string().trim().max(max).default("");
const day = z.union([z.literal("").transform(() => null), z.string().refine(isIsoDate, "Choose a date"), z.null()]).default(null);
const id = z.object({ id: z.uuid() });

export const homeAdSchema = z.object({
  id: z.uuid().nullable().default(null),
  image_url: pictureUrl, image_width: z.number().int().min(1).max(20000), image_height: z.number().int().min(1).max(20000),
  image_alt: z.string().trim().min(3, "Describe the picture in a few words").max(200),
  title_en: line(90), title_ta: line(120), text_en: line(300), text_ta: line(400), button_en: line(30), button_ta: line(40),
  link_url: z.string().trim().max(500).refine((u) => u === "" || /^(https:\/\/[^\s"<>]+|\/(?!\/)[^\s"<>\\]*|#[\w-]+|tel:\+?\d{6,15})$/.test(u), "Use a full address starting with https://, or a page such as /rooms/villa").default(""),
  sponsored: z.boolean().default(false), starts_on: day, ends_on: day, is_on: z.boolean().default(false),
}).refine((a) => !a.starts_on || !a.ends_on || a.ends_on >= a.starts_on, { message: "The last day must be on or after the first day", path: ["ends_on"] });

const FIELDS = ["image_url", "image_width", "image_height", "image_alt", "title_en", "title_ta", "text_en", "text_ta", "button_en", "button_ta", "link_url", "sponsored", "starts_on", "ends_on", "is_on"] as const;

export const homeAdActions = {
  "homead.save": action("website.manage", homeAdSchema, async (i, { actor }) => {
    const values = FIELDS.map((f) => (f === "link_url" ? i.link_url || null : i[f]));
    const row = i.id
      ? await q1<{ id: string }>(`update home_ads set ${FIELDS.map((f, n) => `${f} = $${n + 2}`).join(", ")} where id = $1 returning id`, [i.id, ...values])
      : await q1<{ id: string }>(`insert into home_ads (created_by, ${FIELDS.join(", ")}) values ($1, ${FIELDS.map((_, n) => `$${n + 2}`).join(", ")}) returning id`, [actor.id, ...values]);
    if (!row) throw notFound("Ad");
    await audit(actor, i.id ? "home_ad.changed" : "home_ad.created", "home_ad", row.id, { after: { title: i.title_en, on: i.is_on, from: i.starts_on, to: i.ends_on } });
    return row;
  }),
  "homead.toggle": action("website.manage", id.extend({ on: z.boolean() }), async (i, { actor }) => {
    if (!(await q1(`update home_ads set is_on = $2 where id = $1 returning id`, [i.id, i.on]))) throw notFound("Ad");
    await audit(actor, i.on ? "home_ad.shown" : "home_ad.hidden", "home_ad", i.id);
  }),
  "homead.delete": action("website.manage", id, async (i, { actor }) => {
    const gone = await q1<{ title_en: string; image_url: string }>(`delete from home_ads where id = $1 returning title_en, image_url`, [i.id]);
    if (!gone) throw notFound("Ad");
    await audit(actor, "home_ad.deleted", "home_ad", i.id, { before: gone });
  }),
};
