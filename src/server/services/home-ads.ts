import { q } from "../db";
import { isAllowedImageSrc } from "@/lib/cinematic/schema";
import { todayIST } from "@/lib/dates";

export interface HomeAd {
  id: string;
  image_url: string; image_width: number; image_height: number; image_alt: string;
  title_en: string; title_ta: string; text_en: string; text_ta: string; button_en: string; button_ta: string;
  link_url: string | null;
  sponsored: boolean;
  starts_on: string | null; ends_on: string | null;
  is_on: boolean;
}

export const AD_COLUMNS = `id, image_url, image_width, image_height, image_alt, title_en, title_ta, text_en, text_ta, button_en, button_ta, link_url, sponsored, starts_on::text, ends_on::text, is_on`;
export const ADS_AT_ONCE = 3;

/** The ads for the homepage today. None means the homepage leaves no space for them. */
export async function liveHomeAds(today = todayIST()): Promise<HomeAd[]> {
  try {
    const ads = await q<HomeAd>(`select ${AD_COLUMNS} from home_ads where is_on and (starts_on is null or starts_on <= $1::date) and (ends_on is null or ends_on >= $1::date) order by updated_at desc limit ${ADS_AT_ONCE}`, [today]);
    return ads.filter((a) => isAllowedImageSrc(a.image_url));
  } catch (e) {
    // An ad must never take the homepage down with it.
    console.error("home ads unavailable", e instanceof Error ? e.message : e);
    return [];
  }
}
