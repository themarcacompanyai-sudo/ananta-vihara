import { createTestDb, setDb, type Db } from "@/server/db";
import { addDays, todayIST } from "@/lib/dates";

export async function freshDb(opts: { seedDemo?: boolean } = {}): Promise<Db> {
  const db = await createTestDb(opts);
  setDb(db);
  return db;
}

export async function setSetting(db: Db, key: string, patch: Record<string, unknown>) {
  await db.query(`update site_settings set value = value || $2::jsonb where key = $1`, [key, JSON.stringify(patch)]);
}

export const inDays = (n: number) => addDays(todayIST(), n);

export function guest(n = 1) {
  return { fullName: `Test Guest ${n}`, email: `guest${n}@example.test`, phone: "+91 90000 0000" + (n % 10), city: "Chennai", preferredLanguage: "en" as const };
}

export function bookingInput(over: Partial<{ roomSlug: string; checkIn: string; checkOut: string; adults: number; children: number; n: number }> = {}) {
  return {
    roomSlug: over.roomSlug ?? "single-ac-room",
    checkIn: over.checkIn ?? inDays(10),
    checkOut: over.checkOut ?? inDays(12),
    adults: over.adults ?? 2,
    children: over.children ?? 0,
    guest: guest(over.n ?? 1),
    additionalGuests: [],
    specialRequests: "",
    acceptPolicies: true as const,
  };
}
