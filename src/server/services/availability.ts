import { z } from "zod";
import { q, type Queryable } from "../db";
import { AppError } from "../errors";
import { addDays, daysBetween, isIsoDate, todayIST } from "@/lib/dates";
import { PricingError, quote, validateOccupancy, type Quote } from "@/lib/domain/pricing";
import { getSettings, pricingSettings, type Settings } from "./settings";
import { listPublishedRooms, ratesFor, type Room } from "./rooms";

export const stayQuerySchema = z
  .object({
    checkIn: z.string().refine(isIsoDate, "Invalid check-in date"),
    checkOut: z.string().refine(isIsoDate, "Invalid check-out date"),
    adults: z.coerce.number().int().min(1).max(20),
    children: z.coerce.number().int().min(0).max(20).default(0),
    room: z.string().max(80).optional(),
  })
  .refine((v) => v.checkOut > v.checkIn, { message: "Check-out must be after check-in", path: ["checkOut"] });

export type StayQuery = z.infer<typeof stayQuerySchema>;

export function assertStayWindow(s: Settings, checkIn: string, checkOut: string, now = new Date()): void {
  const today = todayIST(now);
  if (checkIn < today) throw new AppError("invalid_dates", "Check-in cannot be in the past.");
  const nights = daysBetween(checkIn, checkOut);
  if (nights > s.booking.max_nights) throw new AppError("invalid_dates", `Online bookings are limited to ${s.booking.max_nights} nights. Please contact us for longer stays.`);
  if (checkIn > addDays(today, s.booking.max_advance_days)) throw new AppError("invalid_dates", "These dates are not open for booking yet.");
}

/** Releases expired payment holds. Called inside every allocating transaction and by cron. */
export async function expireStaleHolds(tx: Queryable): Promise<number> {
  const expired = await tx.query<{ id: string }>(
    `update bookings set status = 'expired', updated_at = now()
      where status = 'pending_payment' and hold_expires_at < now()
      returning id`,
  );
  if (expired.length) {
    const ids = expired.map((r) => r.id);
    await tx.query(
      `update room_inventory set active = false, released_at = now()
        where booking_id = any($1::uuid[]) and active`,
      [ids],
    );
    await tx.query(`update payment_links set status = 'expired' where booking_id = any($1::uuid[]) and status = 'open'`, [ids]);
    await tx.query(
      `insert into booking_status_history (booking_id, from_status, to_status, note)
       select unnest($1::uuid[]), 'pending_payment', 'expired', 'Payment hold expired'`,
      [ids],
    );
  }
  return expired.length;
}

/** Count of active units free for every night of [checkIn, checkOut). Ignores holds that have already expired. */
export async function freeUnitCount(roomId: string, checkIn: string, checkOut: string, tx?: Queryable): Promise<number> {
  const run = tx ? tx.query.bind(tx) : q;
  const [row] = await run<{ n: number }>(
    `select count(*)::int as n
       from physical_room_units u
      where u.room_id = $1 and u.status = 'active'
        and not exists (
          select 1 from room_inventory i
           where i.unit_id = u.id and i.active
             and i.stay && daterange($2::date, $3::date, '[)')
             and not (i.kind = 'hold' and i.hold_expires_at < now())
        )`,
    [roomId, checkIn, checkOut],
  );
  return row.n;
}

export interface RoomAvailability {
  room: Room;
  available: boolean;
  units_free: number;
  quote: Quote | null;
  reason: string | null;
}

export async function searchAvailability(input: StayQuery, now = new Date()): Promise<{ query: StayQuery; results: RoomAvailability[] }> {
  const settings = await getSettings();
  assertStayWindow(settings, input.checkIn, input.checkOut, now);
  const rooms = (await listPublishedRooms()).filter((r) => !input.room || r.slug === input.room);
  const today = todayIST(now);

  const results = await Promise.all(
    rooms.map(async (room): Promise<RoomAvailability> => {
      const occ = validateOccupancy(room, input.adults, input.children);
      if (occ) return { room, available: false, units_free: 0, quote: null, reason: occ.message };
      const free = await freeUnitCount(room.id, input.checkIn, input.checkOut);
      if (free === 0) return { room, available: false, units_free: 0, quote: null, reason: "Not available for these dates." };
      try {
        const rates = await ratesFor(room.id, input.checkIn, input.checkOut);
        const qt = quote({ room, rates, checkIn: input.checkIn, checkOut: input.checkOut, adults: input.adults, children: input.children, settings: pricingSettings(settings), today });
        return { room, available: true, units_free: free, quote: qt, reason: null };
      } catch (e) {
        if (e instanceof PricingError) return { room, available: false, units_free: free, quote: null, reason: e.message };
        throw e;
      }
    }),
  );
  return { query: input, results };
}

/** Night-by-night availability for a room over a window, for the calendar on room pages. */
export async function roomCalendar(roomId: string, from: string, days: number): Promise<{ date: string; free: boolean }[]> {
  const to = addDays(from, days);
  const rows = await q<{ d: string; busy: number; units: number }>(
    `with nights as (select generate_series($2::date, $3::date - 1, interval '1 day')::date as d),
          units as (select id from physical_room_units where room_id = $1 and status = 'active')
     select n.d::text as d,
            (select count(distinct i.unit_id)::int from room_inventory i
               where i.room_id = $1 and i.active and i.stay @> n.d
                 and not (i.kind = 'hold' and i.hold_expires_at < now())) as busy,
            (select count(*)::int from units) as units
       from nights n order by n.d`,
    [roomId, from, to],
  );
  return rows.map((r) => ({ date: r.d, free: r.units > r.busy }));
}
