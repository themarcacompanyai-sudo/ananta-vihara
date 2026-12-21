export const ROLES = ["super_admin", "administrator", "manager", "receptionist", "accountant", "content_editor"] as const;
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
    ...CONTENT,
  ],
  // Front desk only: no payments, refunds, finance, staff or settings.
  receptionist: [
    "dashboard.view",
    "bookings.view",
    "bookings.manage",
    "frontdesk.checkin",
    "rooms.view",
    "guests.view",
    "guests.manage",
    "housekeeping.manage",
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
};

export function permissionsFor(roles: readonly string[]): Set<Permission> {
  const out = new Set<Permission>();
  for (const r of roles) {
    const perms = ROLE_PERMISSIONS[r as Role];
    if (perms) perms.forEach((p) => out.add(p));
  }
  return out;
}

export function hasPermission(roles: readonly string[], permission: Permission): boolean {
  return permissionsFor(roles).has(permission);
}

/** Only a super admin may grant or revoke super_admin or administrator. */
export function canAssignRole(actorRoles: readonly string[], role: Role): boolean {
  if (actorRoles.includes("super_admin")) return true;
  if (!hasPermission(actorRoles, "staff.manage")) return false;
  return role !== "super_admin" && role !== "administrator";
}

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin",
  administrator: "Administrator",
  manager: "Manager",
  receptionist: "Receptionist",
  accountant: "Accountant",
  content_editor: "Content Editor",
};
