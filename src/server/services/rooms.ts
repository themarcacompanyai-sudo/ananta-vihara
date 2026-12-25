import { q, q1, type Queryable } from "../db";
import type { PricingRate, PricingRoom } from "@/lib/domain/pricing";

export interface RoomImage {
  id: string;
  url: string;
  alt_en: string;
  alt_ta: string;
  is_cover: boolean;
  sort_order: number;
}

export interface Room extends PricingRoom {
  id: string;
  slug: string;
  name_en: string;
  name_ta: string;
  label_en: string;
  summary_en: string;
  summary_ta: string;
  description_en: string;
  description_ta: string;
  bed_configuration_en: string;
  bed_configuration_ta: string;
  amenities: string[];
  size_sqft: number | null;
  status: "draft" | "published" | "archived";
  sort_order: number;
  is_demo: boolean;
  data_source: string | null;
  images: RoomImage[];
  unit_count: number;
}

const ROOM_SELECT = `
  select r.*,
    coalesce((select json_agg(json_build_object('id', i.id, 'url', i.url, 'alt_en', i.alt_en, 'alt_ta', i.alt_ta,
              'is_cover', i.is_cover, 'sort_order', i.sort_order) order by i.is_cover desc, i.sort_order)
              from room_images i where i.room_id = r.id), '[]'::json) as images,
    (select count(*)::int from physical_room_units u where u.room_id = r.id and u.status = 'active') as unit_count
  from rooms r`;

export async function listPublishedRooms(): Promise<Room[]> {
  return q<Room>(`${ROOM_SELECT} where r.status = 'published' and r.deleted_at is null order by r.sort_order, r.name_en`);
}

export async function getPublishedRoom(slug: string): Promise<Room | null> {
  return q1<Room>(`${ROOM_SELECT} where r.slug = $1 and r.status = 'published' and r.deleted_at is null`, [slug]);
}

export async function listAllRooms(): Promise<Room[]> {
  return q<Room>(`${ROOM_SELECT} where r.deleted_at is null order by r.sort_order, r.name_en`);
}

export async function getRoomById(id: string): Promise<Room | null> {
  return q1<Room>(`${ROOM_SELECT} where r.id = $1 and r.deleted_at is null`, [id]);
}

export async function ratesFor(roomId: string, from: string, to: string, tx?: Queryable): Promise<PricingRate[]> {
  const run = tx ? tx.query.bind(tx) : q;
  return run<PricingRate>(
    `select name, starts_on, ends_on, price_paise, min_nights, priority
       from room_rates
      where room_id = $1 and active and starts_on < $3 and ends_on > $2`,
    [roomId, from, to],
  );
}

export function coverImage(room: Pick<Room, "images">): RoomImage | null {
  return room.images.find((i) => i.is_cover) ?? room.images[0] ?? null;
}

export const AMENITY_LABELS: Record<string, { en: string; ta: string }> = {
  air_conditioning: { en: "Air-conditioning", ta: "குளிர்சாதன வசதி" },
  attached_bathroom: { en: "Attached bathroom", ta: "இணைந்த குளியலறை" },
  hot_water: { en: "24/7 hot water", ta: "24/7 வெந்நீர்" },
  kitchenette: { en: "Kitchenette", ta: "சிறிய சமையலறை" },
  sitting_area: { en: "Sitting area", ta: "அமரும் பகுதி" },
  luggage_storage: { en: "Luggage storage", ta: "பயணப்பை சேமிப்பு" },
  wifi: { en: "High-speed Wi-Fi", ta: "அதிவேக Wi-Fi" },
  parking: { en: "Free covered parking", ta: "இலவச மூடிய வாகன நிறுத்தம்" },
  housekeeping: { en: "Daily housekeeping", ta: "தினசரி சுத்தம்" },
  child_amenities_on_request: { en: "Child amenities on request", ta: "கோரிக்கையின் பேரில் குழந்தைகள் வசதிகள்" },
  cctv_common_areas: { en: "CCTV in common areas", ta: "பொதுப் பகுதிகளில் CCTV" },
  drinking_water: { en: "Drinking water", ta: "குடிநீர்" },
  desk: { en: "Desk and seating", ta: "மேசை மற்றும் இருக்கை" },
  tv: { en: "TV", ta: "தொலைக்காட்சி" },
  fridge: { en: "Fridge", ta: "குளிர்பதனப் பெட்டி" },
  extra_bed_on_request: { en: "Extra bed on request", ta: "கோரிக்கையின் பேரில் கூடுதல் படுக்கை" },
  toiletries: { en: "Toiletries", ta: "கழிப்பறை பொருட்கள்" },
};

export function amenityLabel(key: string, locale: "en" | "ta"): string {
  return AMENITY_LABELS[key]?.[locale] || AMENITY_LABELS[key]?.en || key.replace(/_/g, " ");
}
