/**
 * Staff-side room, unit, rate and block management.
 *
 * Blocks go through room_inventory like bookings do, so the same EXCLUDE constraint
 * that stops double bookings also stops a block being placed over a guest's stay.
 */
import { z } from "zod";
import { db, isExclusionViolation, isUniqueViolation, q, q1 } from "../db";
import { AppError, conflict, notFound } from "../errors";
import { addDays, isIsoDate, todayIST } from "@/lib/dates";
import { audit, type AuditActor } from "./audit";
import { AMENITY_LABELS } from "./rooms";

const isoDate = z.string().refine(isIsoDate, "Use a valid date");
const rupees = z.coerce.number().min(1).max(10_000_000);
const toPaise = (r: number) => Math.round(r * 100);

// --- Calendar ---------------------------------------------------------------

export interface CalendarUnit {
  id: string;
  code: string;
  label: string;
  status: string;
  room_id: string;
  room_name: string;
  room_slug: string;
}
export interface CalendarEntry {
  unit_id: string;
  kind: "hold" | "booking" | "block";
  starts_on: string;
  ends_on: string;
  booking_id: string | null;
  reference: string | null;
  guest_name: string | null;
  booking_status: string | null;
  block_kind: string | null;
  block_reason: string | null;
}

export async function calendarGrid(start: string, days: number) {
  const end = addDays(start, days);
  const [units, entries] = await Promise.all([
    q<CalendarUnit>(
      `select u.id, u.code, u.label, u.status, r.id as room_id, r.name_en as room_name, r.slug as room_slug
         from physical_room_units u join rooms r on r.id = u.room_id
        where u.status <> 'retired' and r.deleted_at is null
        order by r.sort_order, r.name_en, u.code`,
    ),
    q<CalendarEntry>(
      `select i.unit_id, i.kind, lower(i.stay)::text as starts_on, upper(i.stay)::text as ends_on, i.booking_id,
              b.reference, g.full_name as guest_name, b.status as booking_status, rb.kind as block_kind, rb.reason as block_reason
         from room_inventory i
         left join bookings b on b.id = i.booking_id
         left join guests g on g.id = b.guest_id
         left join room_blocks rb on rb.id = i.block_id
        where i.active and i.stay && daterange($1::date, $2::date)
          and (i.kind <> 'hold' or i.hold_expires_at > now())`,
      [start, end],
    ),
  ]);
  return { start, end, days, units, entries };
}

// --- Rooms ------------------------------------------------------------------

export const roomInputSchema = z
  .object({
    slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Lower-case letters, numbers and hyphens only"),
    name_en: z.string().trim().min(2).max(120),
    name_ta: z.string().trim().max(160).default(""),
    summary_en: z.string().trim().max(400).default(""),
    summary_ta: z.string().trim().max(600).default(""),
    description_en: z.string().trim().max(5000).default(""),
    description_ta: z.string().trim().max(8000).default(""),
    bed_configuration_en: z.string().trim().max(200).default(""),
    bed_configuration_ta: z.string().trim().max(300).default(""),
    max_adults: z.coerce.number().int().min(1).max(20),
    max_children: z.coerce.number().int().min(0).max(20).default(0),
    max_occupancy: z.coerce.number().int().min(1).max(30),
    base_occupancy: z.coerce.number().int().min(1).max(30),
    base_price_rupees: rupees,
    extra_guest_price_rupees: z.coerce.number().min(0).max(1_000_000).default(0),
    amenities: z.array(z.string().refine((k) => k in AMENITY_LABELS, "Unknown amenity")).default([]),
    size_sqft: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(1).max(100_000).nullable()).default(null),
    sort_order: z.coerce.number().int().min(0).max(1000).default(0),
  })
  .refine((r) => r.max_occupancy >= r.base_occupancy, { message: "Maximum occupancy must be at least the base occupancy", path: ["max_occupancy"] })
  .refine((r) => r.max_occupancy <= r.max_adults + r.max_children, { message: "Maximum occupancy cannot exceed adults + children", path: ["max_occupancy"] });
export type RoomInput = z.infer<typeof roomInputSchema>;

function roomColumns(r: RoomInput) {
  return [
    r.slug, r.name_en, r.name_ta, r.summary_en, r.summary_ta, r.description_en, r.description_ta,
    r.bed_configuration_en, r.bed_configuration_ta, r.max_adults, r.max_children, r.max_occupancy, r.base_occupancy,
    toPaise(r.base_price_rupees), toPaise(r.extra_guest_price_rupees), JSON.stringify(r.amenities), r.size_sqft, r.sort_order,
  ];
}

const slugTaken = () => conflict("slug_taken", "Another accommodation already uses this URL slug.");

export async function createRoom(input: RoomInput, actor: AuditActor): Promise<{ id: string }> {
  try {
    const row = await q1<{ id: string }>(
      `insert into rooms (slug, name_en, name_ta, summary_en, summary_ta, description_en, description_ta, bed_configuration_en, bed_configuration_ta,
                          max_adults, max_children, max_occupancy, base_occupancy, base_price_paise, extra_guest_price_paise, amenities, size_sqft, sort_order,
                          status, data_source)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18,'draft','admin') returning id`,
      roomColumns(input),
    );
    await audit(actor, "room.created", "room", row!.id, { after: { slug: input.slug } });
    return row!;
  } catch (e) {
    if (isUniqueViolation(e)) throw slugTaken();
    throw e;
  }
}

export async function updateRoom(id: string, input: RoomInput, actor: AuditActor): Promise<void> {
  const before = await q1(`select * from rooms where id = $1 and deleted_at is null`, [id]);
  if (!before) throw notFound("Accommodation");
  try {
    await q(
      `update rooms set slug=$1, name_en=$2, name_ta=$3, summary_en=$4, summary_ta=$5, description_en=$6, description_ta=$7,
              bed_configuration_en=$8, bed_configuration_ta=$9, max_adults=$10, max_children=$11, max_occupancy=$12, base_occupancy=$13,
              base_price_paise=$14, extra_guest_price_paise=$15, amenities=$16::jsonb, size_sqft=$17, sort_order=$18
        where id = $19`,
      [...roomColumns(input), id],
    );
  } catch (e) {
    if (isUniqueViolation(e)) throw slugTaken();
    throw e;
  }
  await audit(actor, "room.updated", "room", id, { before, after: input });
}

export async function setRoomStatus(id: string, status: "draft" | "published" | "archived", actor: AuditActor): Promise<void> {
  const room = await q1<{ status: string; name_ta: string; units: number }>(
    `select status, name_ta, (select count(*)::int from physical_room_units u where u.room_id = r.id and u.status = 'active') as units
       from rooms r where id = $1 and deleted_at is null`,
    [id],
  );
  if (!room) throw notFound("Accommodation");
  if (status === "published" && room.units === 0) {
    throw new AppError("no_units", "Add at least one active unit in Room Inventory before publishing: without units nothing can be booked.");
  }
  await q(`update rooms set status = $2 where id = $1`, [id, status]);
  await audit(actor, `room.${status}`, "room", id, { before: { status: room.status }, after: { status } });
}

/** Soft delete. Refused while the room has current or future stays. */
export async function deleteRoom(id: string, actor: AuditActor): Promise<void> {
  const busy = await q1<{ n: number }>(
    `select count(*)::int as n from bookings where room_id = $1 and check_out >= $2 and status in ('pending_payment','requested','confirmed','checked_in')`,
    [id, todayIST()],
  );
  if (busy && busy.n > 0) throw conflict("has_bookings", `This accommodation has ${busy.n} current or upcoming reservation(s). Archive it instead, or move those stays first.`);
  await q(`update rooms set deleted_at = now(), status = 'archived' where id = $1`, [id]);
  await q(`update physical_room_units set status = 'retired' where room_id = $1`, [id]);
  await audit(actor, "room.deleted", "room", id);
}

export const roomImageSchema = z.object({
  url: z
    .string()
    .trim()
    .refine((u) => u.startsWith("/") || /^https:\/\//.test(u), "Use a site path (/images/…) or an https URL"),
  alt_en: z.string().trim().min(3, "Describe the image for screen readers").max(200),
  alt_ta: z.string().trim().max(300).default(""),
  is_cover: z.boolean().default(false),
});

export async function addRoomImage(roomId: string, input: z.infer<typeof roomImageSchema>, actor: AuditActor) {
  return (await db()).transaction(async (tx) => {
    const [room] = await tx.query(`select id from rooms where id = $1 and deleted_at is null`, [roomId]);
    if (!room) throw notFound("Accommodation");
    if (input.is_cover) await tx.query(`update room_images set is_cover = false where room_id = $1`, [roomId]);
    const [img] = await tx.query<{ id: string }>(
      `insert into room_images (room_id, url, alt_en, alt_ta, is_cover, sort_order)
       values ($1, $2, $3, $4, $5, coalesce((select max(sort_order) + 1 from room_images where room_id = $1), 0)) returning id`,
      [roomId, input.url, input.alt_en, input.alt_ta, input.is_cover],
    );
    await audit(actor, "room.image_added", "room", roomId, { after: { url: input.url } }, tx);
    return img;
  });
}

export async function updateRoomImage(roomId: string, imageId: string, patch: { is_cover?: boolean; move?: "up" | "down"; remove?: boolean }, actor: AuditActor) {
  await (await db()).transaction(async (tx) => {
    const imgs = await tx.query<{ id: string; sort_order: number }>(`select id, sort_order from room_images where room_id = $1 order by sort_order, created_at`, [roomId]);
    const idx = imgs.findIndex((i) => i.id === imageId);
    if (idx < 0) throw notFound("Image");
    if (patch.remove) {
      await tx.query(`delete from room_images where id = $1`, [imageId]);
    } else if (patch.is_cover) {
      await tx.query(`update room_images set is_cover = (id = $2) where room_id = $1`, [roomId, imageId]);
    } else if (patch.move) {
      const swap = patch.move === "up" ? idx - 1 : idx + 1;
      if (swap < 0 || swap >= imgs.length) return;
      const order = imgs.map((i) => i.id);
      [order[idx], order[swap]] = [order[swap], order[idx]];
      for (let n = 0; n < order.length; n++) await tx.query(`update room_images set sort_order = $2 where id = $1`, [order[n], n]);
    }
    await audit(actor, "room.image_updated", "room", roomId, { after: { imageId, ...patch } }, tx);
  });
}

// --- Units ------------------------------------------------------------------

export const unitSchema = z.object({
  room_id: z.string().uuid(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{1,20}$/, "Letters, numbers and hyphens, up to 20"),
  label: z.string().trim().max(80).default(""),
  notes: z.string().trim().max(500).default(""),
});

export async function createUnit(input: z.infer<typeof unitSchema>, actor: AuditActor) {
  try {
    const row = await q1<{ id: string }>(`insert into physical_room_units (room_id, code, label, notes) values ($1,$2,$3,$4) returning id`, [
      input.room_id, input.code, input.label, input.notes,
    ]);
    await audit(actor, "unit.created", "unit", row!.id, { after: input });
    return row!;
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict("code_taken", "That unit code is already in use.");
    throw e;
  }
}

export const unitPatchSchema = z.object({
  label: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
  status: z.enum(["active", "maintenance", "retired"]).optional(),
});

export async function updateUnit(id: string, patch: z.infer<typeof unitPatchSchema>, actor: AuditActor) {
  const before = await q1<{ status: string }>(`select * from physical_room_units where id = $1`, [id]);
  if (!before) throw notFound("Unit");
  if (patch.status === "retired" && before.status !== "retired") {
    const future = await q1<{ n: number }>(
      `select count(*)::int as n from room_inventory where unit_id = $1 and active and kind <> 'block' and upper(stay) > $2::date`,
      [id, todayIST()],
    );
    if (future && future.n > 0) throw conflict("unit_has_stays", "This unit has current or upcoming stays. Move them before retiring it.");
  }
  await q(
    `update physical_room_units set label = coalesce($2, label), notes = coalesce($3, notes), status = coalesce($4, status) where id = $1`,
    [id, patch.label ?? null, patch.notes ?? null, patch.status ?? null],
  );
  await audit(actor, "unit.updated", "unit", id, { before, after: patch });
}

// --- Blocks -----------------------------------------------------------------

export const blockSchema = z
  .object({
    unit_id: z.string().uuid(),
    starts_on: isoDate,
    ends_on: isoDate,
    kind: z.enum(["maintenance", "owner_use", "other"]),
    reason: z.string().trim().min(3, "Give a reason").max(300),
  })
  .refine((b) => b.ends_on > b.starts_on, { message: "End must be after start", path: ["ends_on"] });

export async function createBlock(input: z.infer<typeof blockSchema>, actor: AuditActor) {
  try {
    return await (await db()).transaction(async (tx) => {
      const [unit] = await tx.query<{ room_id: string }>(`select room_id from physical_room_units where id = $1 and status <> 'retired'`, [input.unit_id]);
      if (!unit) throw notFound("Unit");
      const [block] = await tx.query<{ id: string }>(
        `insert into room_blocks (unit_id, starts_on, ends_on, kind, reason, created_by) values ($1,$2,$3,$4,$5,$6) returning id`,
        [input.unit_id, input.starts_on, input.ends_on, input.kind, input.reason, actor.id],
      );
      await tx.query(
        `insert into room_inventory (unit_id, room_id, stay, kind, block_id) values ($1, $2, daterange($3::date, $4::date), 'block', $5)`,
        [input.unit_id, unit.room_id, input.starts_on, input.ends_on, block.id],
      );
      await audit(actor, "inventory.blocked", "unit", input.unit_id, { after: input }, tx);
      return block;
    });
  } catch (e) {
    if (isExclusionViolation(e)) {
      const clash = await q<{ reference: string | null; starts_on: string; ends_on: string }>(
        `select b.reference, lower(i.stay)::text as starts_on, upper(i.stay)::text as ends_on
           from room_inventory i left join bookings b on b.id = i.booking_id
          where i.unit_id = $1 and i.active and i.stay && daterange($2::date, $3::date) limit 3`,
        [input.unit_id, input.starts_on, input.ends_on],
      );
      const what = clash.map((c) => (c.reference ? `${c.reference} (${c.starts_on} → ${c.ends_on})` : `another block (${c.starts_on} → ${c.ends_on})`)).join(", ");
      throw conflict("unit_occupied", `These dates overlap ${what || "an existing stay"}. Move or cancel that first.`);
    }
    throw e;
  }
}

export async function cancelBlock(blockId: string, actor: AuditActor) {
  await (await db()).transaction(async (tx) => {
    const [b] = await tx.query<{ unit_id: string }>(`update room_blocks set cancelled_at = now() where id = $1 and cancelled_at is null returning unit_id`, [blockId]);
    if (!b) throw notFound("Block");
    await tx.query(`update room_inventory set active = false, released_at = now() where block_id = $1 and active`, [blockId]);
    await audit(actor, "inventory.unblocked", "unit", b.unit_id, { after: { blockId } }, tx);
  });
}

// --- Seasonal rates ---------------------------------------------------------

export const rateSchema = z
  .object({
    room_id: z.string().uuid(),
    name: z.string().trim().min(2).max(80),
    starts_on: isoDate,
    ends_on: isoDate,
    price_rupees: rupees,
    min_nights: z.coerce.number().int().min(1).max(30).default(1),
    priority: z.coerce.number().int().min(0).max(100).default(0),
  })
  .refine((r) => r.ends_on > r.starts_on, { message: "End must be after start", path: ["ends_on"] });

export async function createRate(input: z.infer<typeof rateSchema>, actor: AuditActor) {
  const row = await q1<{ id: string }>(
    `insert into room_rates (room_id, name, starts_on, ends_on, price_paise, min_nights, priority) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [input.room_id, input.name, input.starts_on, input.ends_on, toPaise(input.price_rupees), input.min_nights, input.priority],
  );
  await audit(actor, "rate.created", "room", input.room_id, { after: input });
  return row!;
}

export async function setRateActive(id: string, active: boolean, actor: AuditActor) {
  const r = await q1<{ room_id: string }>(`update room_rates set active = $2 where id = $1 returning room_id`, [id, active]);
  if (!r) throw notFound("Rate");
  await audit(actor, active ? "rate.activated" : "rate.deactivated", "room", r.room_id, { after: { rateId: id } });
}

export async function inventoryOverview() {
  const today = todayIST();
  const [rooms, units, blocks, rates] = await Promise.all([
    q<{ id: string; name_en: string; status: string; base_price_paise: number }>(
      `select id, name_en, status, base_price_paise from rooms where deleted_at is null order by sort_order, name_en`,
    ),
    q<{ id: string; room_id: string; code: string; label: string; status: string; notes: string; next_stay: string | null }>(
      `select u.id, u.room_id, u.code, u.label, u.status, u.notes,
              (select min(lower(i.stay))::text from room_inventory i where i.unit_id = u.id and i.active and i.kind <> 'block' and upper(i.stay) > $1::date) as next_stay
         from physical_room_units u order by u.code`,
      [today],
    ),
    q<{ id: string; unit_id: string; unit_code: string; starts_on: string; ends_on: string; kind: string; reason: string }>(
      `select rb.id, rb.unit_id, u.code as unit_code, rb.starts_on::text, rb.ends_on::text, rb.kind, rb.reason
         from room_blocks rb join physical_room_units u on u.id = rb.unit_id
        where rb.cancelled_at is null and rb.ends_on > $1::date order by rb.starts_on`,
      [today],
    ),
    q<{ id: string; room_id: string; name: string; starts_on: string; ends_on: string; price_paise: number; min_nights: number; priority: number; active: boolean }>(
      `select id, room_id, name, starts_on::text, ends_on::text, price_paise, min_nights, priority, active
         from room_rates where ends_on > $1::date order by starts_on`,
      [today],
    ),
  ]);
  return { rooms, units, blocks, rates };
}
