import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { env, integrations, sessionSecret } from "../env";
import { hmacSha256Hex, safeEqual } from "../crypto";
import { q, q1 } from "../db";
import { AppError, forbidden, unauthorized } from "../errors";
import { permissionsFor, ROLES, type Permission, type PermissionOverride, type Role } from "@/lib/domain/rbac";
import { homeFor } from "@/components/admin/nav";
import type { AuditActor } from "../services/audit";

export interface SessionUser {
  id: string;
  email: string;
}

export interface StaffUser extends SessionUser {
  fullName: string;
  roles: string[];
  permissions: Set<Permission>;
  /** True when the account requires MFA and this session has not completed it. */
  mfaPending: boolean;
  /** The role a super admin is previewing, if any. */
  viewAs?: Role | null;
  canViewAs?: boolean;
}

const DEV_COOKIE = "av_dev_session";
export const VIEW_AS_COOKIE = "av_view_as";

function devAuthEnabled(): boolean {
  const e = env();
  // Passwordless demo sign-in never runs on a hosted deployment, whatever APP_ENV says.
  if (process.env.VERCEL) return false;
  return e.AUTH_PROVIDER === "dev" || (!integrations.supabaseAuth() && e.APP_ENV === "development");
}

export function authMode(): "supabase" | "dev" | "unconfigured" {
  if (devAuthEnabled()) {
    if (env().APP_ENV !== "development") return "unconfigured";
    return "dev";
  }
  return integrations.supabaseAuth() ? "supabase" : "unconfigured";
}

export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(env().NEXT_PUBLIC_SUPABASE_URL!, env().NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are read-only there; proxy refreshes them.
        }
      },
    },
  });
}

// ---- dev adapter (development only) ---------------------------------------

function signDev(payload: string): string {
  return `${Buffer.from(payload).toString("base64url")}.${hmacSha256Hex(sessionSecret(), payload)}`;
}

function readDev(value: string | undefined): SessionUser | null {
  if (!value) return null;
  const [b64, sig] = value.split(".");
  if (!b64 || !sig) return null;
  const payload = Buffer.from(b64, "base64url").toString();
  if (!safeEqual(hmacSha256Hex(sessionSecret(), payload), sig)) return null;
  const data = JSON.parse(payload) as SessionUser & { exp: number };
  return data.exp > Date.now() ? { id: data.id, email: data.email } : null;
}

export async function devSignIn(email: string): Promise<SessionUser> {
  if (authMode() !== "dev") throw forbidden("Development sign-in is disabled.");
  const normalized = email.trim().toLowerCase();
  let user = await q1<{ id: string; email: string }>(`select id, email from auth.users where lower(email) = $1`, [normalized]);
  if (!user) {
    [user] = await q<{ id: string; email: string }>(`insert into auth.users (email) values ($1) returning id, email`, [normalized]);
  }
  const store = await cookies();
  store.set(DEV_COOKIE, signDev(JSON.stringify({ id: user.id, email: user.email, exp: Date.now() + 8 * 3600_000 })), {
    httpOnly: true,
    sameSite: "lax",
    secure: env().APP_URL.startsWith("https"),
    path: "/",
    maxAge: 8 * 3600,
  });
  return user;
}

// ---- common ---------------------------------------------------------------

export async function getSessionUser(): Promise<SessionUser | null> {
  const mode = authMode();
  if (mode === "dev") return readDev((await cookies()).get(DEV_COOKIE)?.value);
  if (mode === "supabase") {
    const supabase = await supabaseServer();
    const { data } = await supabase.auth.getUser(); // validates the JWT with Supabase
    return data.user?.email ? { id: data.user.id, email: data.user.email } : null;
  }
  return null;
}

export async function signOut(): Promise<void> {
  const store = await cookies();
  store.delete(DEV_COOKIE);
  if (authMode() === "supabase") await (await supabaseServer()).auth.signOut();
}

/** Ensures a profile row exists for a signed-in user (guests and staff). */
export async function ensureProfile(user: SessionUser): Promise<void> {
  await q(
    `insert into profiles (id, email) values ($1, $2) on conflict (id) do update set email = excluded.email, last_sign_in_at = now()`,
    [user.id, user.email],
  );
}

export async function getStaffUser(): Promise<StaffUser | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const row = await q1<{ full_name: string; is_staff: boolean; is_active: boolean; mfa_required: boolean; roles: string[]; overrides: PermissionOverride[] }>(
    `select p.full_name, p.is_staff, p.is_active, p.mfa_required,
            coalesce(array_agg(ur.role_key) filter (where ur.role_key is not null), '{}') as roles,
            (select coalesce(jsonb_agg(jsonb_build_array(role_key, permission, allowed)), '[]'::jsonb) from role_permissions) as overrides
       from profiles p left join user_roles ur on ur.user_id = p.id
      where p.id = $1
      group by p.id`,
    [user.id],
  );
  if (!row || !row.is_staff || !row.is_active || row.roles.length === 0) return null;
  let mfaPending = false;
  if (row.mfa_required && authMode() === "supabase") {
    const { data } = await (await supabaseServer()).auth.mfa.getAuthenticatorAssuranceLevel();
    mfaPending = data?.currentLevel !== "aal2";
  }
  // "View as role": a super admin can narrow their own session to check what others see. It never adds access.
  const asked = row.roles.includes("super_admin") ? (await cookies()).get(VIEW_AS_COOKIE)?.value : undefined;
  const viewAs = asked && asked !== "super_admin" && (ROLES as readonly string[]).includes(asked) ? (asked as Role) : null;
  const roles = viewAs ? [viewAs] : row.roles;
  return { ...user, fullName: row.full_name, roles, permissions: permissionsFor(roles, row.overrides), mfaPending, viewAs, canViewAs: row.roles.includes("super_admin") };
}

/** For Server Components / pages: redirects instead of throwing. */
export async function requireStaffPage(permission?: Permission): Promise<StaffUser> {
  const staff = await getStaffUser();
  if (!staff) {
    const h = await headers();
    redirect(`/admin/login?next=${encodeURIComponent(h.get("x-pathname") ?? "/admin")}`);
  }
  if (staff.mfaPending) redirect("/admin/mfa");
  if (permission && !staff.permissions.has(permission)) redirect(homeFor(staff.permissions, permission));
  return staff;
}

/** For route handlers and server actions: throws AppError (401/403). */
export async function requireStaff(permission?: Permission): Promise<StaffUser> {
  const staff = await getStaffUser();
  if (!staff) throw unauthorized();
  if (staff.mfaPending) throw new AppError("mfa_required", "Complete two-factor verification first.", 403);
  if (permission && !staff.permissions.has(permission)) throw forbidden();
  return staff;
}

export async function actorFor(user: { id: string; email: string } | null): Promise<AuditActor> {
  const h = await headers();
  return {
    id: user?.id ?? null,
    email: user?.email ?? null,
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: h.get("user-agent"),
  };
}

export function assertSameOrigin(h: Headers): void {
  const origin = h.get("origin");
  if (!origin) return; // same-origin form posts from older browsers; cookies are SameSite=Lax
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host || new URL(origin).host !== host) throw new AppError("bad_origin", "Cross-site request blocked.", 403);
}
