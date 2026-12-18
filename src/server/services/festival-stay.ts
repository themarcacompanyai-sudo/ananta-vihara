import "server-only";
import { addDays, daysBetween, todayIST } from "@/lib/dates";
import { searchAvailability } from "./availability";
import { getSettings } from "./settings";
import type { Festival } from "./content";

/** A short stay around the festival's opening; guests can widen it in the booking flow. */
const SUGGESTED_NIGHTS = 2;

/**
 * Live room availability for a festival's dates (2 adults). Only rooms the
 * inventory ledger says are free are returned as bookable.
 */
export async function festivalStay(f: Pick<Festival, "starts_on" | "ends_on">) {
  const settings = await getSettings();
  const today = todayIST();
  if (f.ends_on < today) return null;
  const checkIn = f.starts_on > today ? f.starts_on : today;
  const span = Math.max(1, daysBetween(checkIn, f.ends_on) + 1);
  const checkOut = addDays(checkIn, Math.min(span, SUGGESTED_NIGHTS, settings.booking.max_nights));
  try {
    const { results } = await searchAvailability({ checkIn, checkOut, adults: 2, children: 0 });
    return { checkIn, checkOut, nights: daysBetween(checkIn, checkOut), rooms: results.filter((r) => r.available && r.quote) };
  } catch {
    // Outside the bookable window (e.g. too far ahead) — no live offer.
    return null;
  }
}
