export const ROLES = ["super_admin", "administrator", "manager", "receptionist", "accountant", "content_editor", "housekeeping"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "dashboard.view",
  "bookings.view",
  "bookings.manage",
  "bookings.cancel",
  "frontdesk.checkin",
  "rooms.view",
  "rooms.manage",
  "rates.manage",
  "inventory.block",
  "guests.view",
  "guests.manage",
  "payments.view",
  "payments.record",
  "refunds.manage",
  "finance.reports",
  "housekeeping.manage",
  "temples.manage",
  "festivals.manage",
  "content.verify",
  "articles.manage",
  "articles.approve",
  "articles.publish",
  "ai.generate",
  "media.manage",
  "cinematic.manage",
  "reviews.manage",
  "planner.manage",
  "analytics.view",
  "notifications.view",
  "settings.manage",
  "staff.manage",
  "audit.view",
  "bookings.collect",
  "calendar.view",
  "automations.manage",
  "seo.manage",
  "website.manage",
  "social.manage",
  "content.approve",
  "ads.view",
  "ads.meta",
  "ads.google",
  "leads.manage",
  "id_proofs.view",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ALL = [...PERMISSIONS];

const CONTENT: Permission[] = [
  "temples.manage",
  "festivals.manage",
  "articles.manage",
  "ai.generate",
  "media.manage",
  "cinematic.manage",
  "reviews.manage",
  "planner.manage",
  "seo.manage",
  "website.manage",
  "social.manage",
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  super_admin: ALL,
  administrator: ALL,
  manager: [
    "dashboard.view",
    "bookings.view",
    "bookings.manage",
    "bookings.cancel",
    "frontdesk.checkin",
    "rooms.view",
    "rooms.manage",
    "rates.manage",
    "inventory.block",
    "guests.view",
    "guests.manage",
    "payments.view",
    "payments.record",
    "housekeeping.manage",
    "analytics.view",
    "notifications.view",
    "bookings.collect",
    "calendar.view",
    "automations.manage",
    "content.approve",
    "content.verify",
    "articles.approve",
    "articles.publish",
    "ads.view",
    "ads.meta",
    "ads.google",
    "leads.manage",
    "id_proofs.view",
    "audit.view",
    ...CONTENT,
  ],
  // Front desk: may collect money for a booking, but has no payments page, refunds, finance, staff or settings.
  receptionist: [
    "dashboard.view",
    "bookings.view",
    "bookings.manage",
    "bookings.cancel",
    "bookings.collect",
    "frontdesk.checkin",
    "calendar.view",
    "inventory.block",
    "rooms.view",
    "guests.view",
    "guests.manage",
    "housekeeping.manage",
    "leads.manage",
  ],
  accountant: [
    "dashboard.view",
    "bookings.view",
    "guests.view",
    "payments.view",
    "payments.record",
    "refunds.manage",
    "finance.reports",
    "analytics.view",
  ],
  content_editor: ["dashboard.view", ...CONTENT],
  housekeeping: ["housekeeping.manage"],
};

/** A change made in the permission table: [role, permission, allowed]. */
export type PermissionOverride = readonly [role: string, permission: string, allowed: boolean];

const ALWAYS_FULL: readonly string[] = ["super_admin", "administrator"];

/** Everything the roles allow: the built-in defaults, then the permission table. Super admins always have full access. */
export function permissionsFor(roles: readonly string[], overrides: readonly PermissionOverride[] = []): Set<Permission> {
  const out = new Set<Permission>();
  for (const r of roles) {
    const perms = new Set<Permission>(ROLE_PERMISSIONS[r as Role] ?? []);
    if (perms.size && !ALWAYS_FULL.includes(r)) {
      for (const [role, permission, allowed] of overrides) {
        if (role !== r || !(PERMISSIONS as readonly string[]).includes(permission)) continue;
        if (allowed) perms.add(permission as Permission);
        else perms.delete(permission as Permission);
      }
    }
    perms.forEach((p) => out.add(p));
  }
  return out;
}

export function hasPermission(roles: readonly string[], permission: Permission): boolean {
  return permissionsFor(roles).has(permission);
}

/** Only a super admin may grant or revoke super_admin or administrator. */
export function canAssignRole(actorRoles: readonly string[], role: Role, permissions?: ReadonlySet<Permission>): boolean {
  if (actorRoles.includes("super_admin")) return true;
  if (!(permissions ? permissions.has("staff.manage") : hasPermission(actorRoles, "staff.manage"))) return false;
  return role !== "super_admin" && role !== "administrator";
}

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super admin",
  administrator: "Administrator",
  manager: "Manager",
  receptionist: "Front desk",
  accountant: "Accountant",
  content_editor: "Content editor",
  housekeeping: "Housekeeping",
};

export interface AdminModule {
  key: string;
  label: string;
  /** Needed to open the page. */
  view: Permission;
  /** What the permission table switches on and off for this module. */
  grants: readonly Permission[];
}

/** The console's modules, in menu order. */
export const MODULES: readonly AdminModule[] = [
  { key: "dashboard", label: "Business analytics", view: "analytics.view", grants: ["analytics.view"] },
  { key: "bookings", label: "Bookings", view: "bookings.view", grants: ["bookings.view", "bookings.manage", "bookings.cancel", "bookings.collect", "frontdesk.checkin"] },
  { key: "calendar", label: "Calendar", view: "calendar.view", grants: ["calendar.view", "inventory.block"] },
  { key: "rooms", label: "Rooms & pricing", view: "rooms.manage", grants: ["rooms.view", "rooms.manage", "rates.manage"] },
  { key: "guests", label: "Guests", view: "guests.view", grants: ["guests.view", "guests.manage"] },
  { key: "payments", label: "Payments", view: "payments.view", grants: ["payments.view", "payments.record"] },
  { key: "automations", label: "Automations", view: "automations.manage", grants: ["automations.manage"] },
  { key: "housekeeping", label: "Housekeeping", view: "housekeeping.manage", grants: ["housekeeping.manage"] },
  { key: "seo", label: "SEO & AI blog", view: "seo.manage", grants: ["seo.manage", "articles.manage", "ai.generate"] },
  { key: "website", label: "Website content", view: "website.manage", grants: ["website.manage"] },
  { key: "social", label: "Content calendar", view: "social.manage", grants: ["social.manage"] },
  { key: "journey", label: "Journey planner", view: "planner.manage", grants: ["planner.manage"] },
  { key: "ads", label: "All ads", view: "ads.view", grants: ["ads.view"] },
  { key: "meta", label: "Meta Ads", view: "ads.meta", grants: ["ads.meta"] },
  { key: "google", label: "Google Ads", view: "ads.google", grants: ["ads.google"] },
  { key: "leads", label: "Leads pipeline", view: "leads.manage", grants: ["leads.manage"] },
  { key: "staff", label: "Staff & roles", view: "staff.manage", grants: ["staff.manage"] },
  { key: "audit", label: "Audit log", view: "audit.view", grants: ["audit.view"] },
  { key: "settings", label: "Settings", view: "settings.manage", grants: ["settings.manage"] },
];

/** Roles whose access the permission table can change. */
export const EDITABLE_ROLES = ROLES.filter((r) => !ALWAYS_FULL.includes(r));
