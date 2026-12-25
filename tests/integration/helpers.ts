import { createTestDb, setDb, type Db } from "@/server/db";
import { SYSTEM_ACTOR } from "@/server/services/audit";
import type { StaffUser } from "@/server/auth/session";
import { CONSOLE_ACTIONS } from "@/server/console/registry";
import { permissionsFor, type Role } from "@/lib/domain/rbac";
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

/** A signed-in member of staff for tests, able to run console actions the way the API does. */
export async function consoleStaff(db: Db, role: Role = "super_admin") {
  const [u] = await db.query<{ id: string }>(`insert into auth.users (id) values (gen_random_uuid()) returning id`);
  const email = `${role}-${u.id.slice(0, 6)}@example.test`;
  await db.query(`insert into profiles (id, email, full_name, is_staff, is_active) values ($1, $2, 'Desk', true, true)`, [u.id, email]);
  await db.query(`insert into user_roles (user_id, role_key) values ($1, $2)`, [u.id, role]);
  const staff = { id: u.id, email, fullName: "Desk", roles: [role], permissions: permissionsFor([role]), mfaPending: false } as unknown as StaffUser;
  const actor = { ...SYSTEM_ACTOR, id: u.id, email };
  const run = async <T = unknown>(name: string, input: unknown = {}): Promise<T> => {
    const def = CONSOLE_ACTIONS[name];
    if (!staff.permissions.has(def.permission)) throw new Error("forbidden");
    return (await def.run(def.schema.parse(input) as never, { staff, actor })) as T;
  };
  return { id: u.id, staff, actor, run };
}
