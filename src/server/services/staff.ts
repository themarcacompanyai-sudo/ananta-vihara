/**
 * Staff accounts. There is no public admin registration: accounts are created here by
 * someone with staff.manage, and roles are checked with canAssignRole on the server.
 */
import "server-only";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { db, q, q1 } from "../db";
import { env } from "../env";
import { AppError, forbidden, notConfigured, notFound } from "../errors";
import { authMode, type StaffUser } from "../auth/session";
import { canAssignRole, ROLES, type Role } from "@/lib/domain/rbac";
import { audit, type AuditActor } from "./audit";

export interface StaffRow {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  mfa_required: boolean;
  last_sign_in_at: Date | null;
  created_at: Date;
  roles: Role[];
}

export async function listStaff(): Promise<StaffRow[]> {
  return q<StaffRow>(
    `select p.id, p.email, p.full_name, p.is_active, p.mfa_required, p.last_sign_in_at, p.created_at,
            coalesce(array_agg(ur.role_key order by r.rank desc) filter (where ur.role_key is not null), '{}') as roles
       from profiles p left join user_roles ur on ur.user_id = p.id left join roles r on r.key = ur.role_key
      where p.is_staff
      group by p.id order by p.is_active desc, p.full_name, p.email`,
  );
}

const rolesField = z.array(z.enum(ROLES)).min(1, "Choose at least one role").max(ROLES.length);

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  full_name: z.string().trim().min(2).max(120),
  roles: rolesField,
  mfa_required: z.boolean().default(false),
});

function assertAssignable(actor: StaffUser, roles: readonly Role[]) {
  const bad = roles.filter((r) => !canAssignRole(actor.roles, r, actor.permissions));
  if (bad.length) throw forbidden(`You cannot assign: ${bad.join(", ")}.`);
}

function supabaseAdmin() {
  const e = env();
  if (!e.NEXT_PUBLIC_SUPABASE_URL || !e.SUPABASE_SERVICE_ROLE_KEY) throw notConfigured("Supabase service role (needed to invite staff)");
  return createClient(e.NEXT_PUBLIC_SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * Creates (or promotes) a staff account. In production Supabase emails the person an
 * invitation link to set their own password; no password is ever handled here.
 */
export async function inviteStaff(input: z.infer<typeof inviteSchema>, actor: StaffUser, auditActor: AuditActor) {
  assertAssignable(actor, input.roles);
  const mode = authMode();
  let userId: string;
  let invited = false;
  const existing = await q1<{ id: string }>(`select id from profiles where lower(email) = $1`, [input.email]);
  if (existing) {
    userId = existing.id;
  } else if (mode === "supabase") {
    const { data, error } = await supabaseAdmin().auth.admin.inviteUserByEmail(input.email, {
      redirectTo: `${env().APP_URL}/admin/reset-password`,
      data: { full_name: input.full_name },
    });
    if (error || !data.user) throw new AppError("invite_failed", error?.message ?? "Supabase did not create the user.", 502);
    userId = data.user.id;
    invited = true;
  } else if (mode === "dev") {
    const u = await q1<{ id: string }>(
      `insert into auth.users (email) values ($1) on conflict do nothing returning id`,
      [input.email],
    );
    userId = u?.id ?? (await q1<{ id: string }>(`select id from auth.users where lower(email) = $1`, [input.email]))!.id;
  } else {
    throw notConfigured("Authentication");
  }
  await (await db()).transaction(async (tx) => {
    await tx.query(
      `insert into profiles (id, email, full_name, is_staff, is_active, mfa_required) values ($1, $2, $3, true, true, $4)
       on conflict (id) do update set full_name = excluded.full_name, is_staff = true, is_active = true, mfa_required = excluded.mfa_required`,
      [userId, input.email, input.full_name, input.mfa_required],
    );
    await tx.query(`delete from user_roles where user_id = $1`, [userId]);
    for (const r of input.roles) await tx.query(`insert into user_roles (user_id, role_key, granted_by) values ($1, $2, $3)`, [userId, r, actor.id]);
    await audit(auditActor, existing ? "staff.promoted" : "staff.invited", "profile", userId, { after: { email: input.email, roles: input.roles } }, tx);
  });
  return { id: userId, invited };
}

export const staffPatchSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  roles: rolesField.optional(),
  is_active: z.boolean().optional(),
  mfa_required: z.boolean().optional(),
});

export async function updateStaff(id: string, patch: z.infer<typeof staffPatchSchema>, actor: StaffUser, auditActor: AuditActor) {
  const target = (await listStaff()).find((s) => s.id === id);
  if (!target) throw notFound("Staff member");
  if (id === actor.id && (patch.roles || patch.is_active === false)) {
    throw new AppError("self_change", "You cannot change your own roles or deactivate yourself. Ask another administrator.", 409);
  }
  // Only a super admin may change a super admin or an administrator.
  if (target.roles.some((r) => !canAssignRole(actor.roles, r, actor.permissions))) throw forbidden("Only a Super Admin can change this account.");
  if (patch.roles) assertAssignable(actor, patch.roles);

  const losesSuper = target.roles.includes("super_admin") && ((patch.roles && !patch.roles.includes("super_admin")) || patch.is_active === false);
  await (await db()).transaction(async (tx) => {
    if (losesSuper) {
      const [{ n }] = await tx.query<{ n: number }>(
        `select count(*)::int as n from user_roles ur join profiles p on p.id = ur.user_id where ur.role_key = 'super_admin' and p.is_active and p.id <> $1`,
        [id],
      );
      if (n === 0) throw new AppError("last_super_admin", "At least one active Super Admin must remain.", 409);
    }
    await tx.query(
      `update profiles set full_name = coalesce($2, full_name), is_active = coalesce($3, is_active), mfa_required = coalesce($4, mfa_required) where id = $1`,
      [id, patch.full_name ?? null, patch.is_active ?? null, patch.mfa_required ?? null],
    );
    if (patch.roles) {
      await tx.query(`delete from user_roles where user_id = $1`, [id]);
      for (const r of patch.roles) await tx.query(`insert into user_roles (user_id, role_key, granted_by) values ($1, $2, $3)`, [id, r, actor.id]);
    }
    await audit(auditActor, "staff.updated", "profile", id, { before: { roles: target.roles, is_active: target.is_active, mfa_required: target.mfa_required }, after: patch }, tx);
  });
}
