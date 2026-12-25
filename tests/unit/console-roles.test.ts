import { describe, expect, it } from "vitest";
import { canAssignRole, EDITABLE_ROLES, MODULES, PERMISSIONS, permissionsFor, ROLE_PERMISSIONS } from "@/lib/domain/rbac";
import { CONSOLE_NAV, homeFor } from "@/components/admin/nav";
import { auditDetail, auditTitle } from "@/lib/domain/audit-text";

const open = (role: string, overrides: Parameters<typeof permissionsFor>[1] = []) => {
  const p = permissionsFor([role], overrides);
  return MODULES.filter((m) => p.has(m.view)).map((m) => m.key);
};

describe("console roles match the approved design", () => {
  it("gives each role its modules", () => {
    expect(open("super_admin")).toHaveLength(19);
    expect(open("manager")).toEqual(MODULES.map((m) => m.key).filter((k) => k !== "staff" && k !== "settings"));
    expect(open("receptionist")).toEqual(["bookings", "calendar", "guests", "housekeeping", "leads"]);
    expect(open("housekeeping")).toEqual(["housekeeping"]);
    expect(open("content_editor")).toEqual(["seo", "website", "social", "journey"]);
  });
  it("lets only super admins, administrators and managers approve content or see ID proofs", () => {
    for (const r of ["receptionist", "housekeeping", "content_editor", "accountant"]) {
      expect(permissionsFor([r]).has("content.approve")).toBe(false);
      expect(permissionsFor([r]).has("id_proofs.view")).toBe(false);
    }
    expect(permissionsFor(["manager"]).has("content.approve")).toBe(true);
  });
  it("has one menu item per module, each opened by that module's permission", () => {
    expect(CONSOLE_NAV.map((n) => [n.label, n.permission])).toEqual(MODULES.map((m) => [m.label, m.view]));
  });
});

describe("permission table", () => {
  it("adds and removes access for the named role only", () => {
    expect(open("receptionist", [["receptionist", "payments.view", true]])).toContain("payments");
    expect(open("receptionist", [["receptionist", "leads.manage", false]])).not.toContain("leads");
    expect(open("receptionist", [["manager", "payments.view", true]])).not.toContain("payments");
  });
  it("cannot reduce a super admin or administrator", () => {
    const cut = PERMISSIONS.flatMap((p) => [["super_admin", p, false] as const, ["administrator", p, false] as const]);
    expect(permissionsFor(["super_admin"], cut).size).toBe(ROLE_PERMISSIONS.super_admin.length);
    expect(permissionsFor(["administrator"], cut).size).toBe(PERMISSIONS.length);
    expect(EDITABLE_ROLES).not.toContain("super_admin");
  });
  it("ignores unknown roles and permissions", () => {
    expect(permissionsFor(["hacker"], [["hacker", "staff.manage", true]]).size).toBe(0);
    expect(permissionsFor(["housekeeping"], [["housekeeping", "root.everything", true]]).size).toBe(1);
  });
  it("never lets a granted staff manager create a super admin", () => {
    const perms = permissionsFor(["manager"], [["manager", "staff.manage", true]]);
    expect(canAssignRole(["manager"], "receptionist", perms)).toBe(true);
    expect(canAssignRole(["manager"], "super_admin", perms)).toBe(false);
  });
});

describe("landing page", () => {
  it("sends each role to something it can open", () => {
    expect(homeFor(permissionsFor(["super_admin"]))).toBe("/admin");
    expect(homeFor(permissionsFor(["receptionist"]))).toBe("/admin/reservations");
    expect(homeFor(permissionsFor(["housekeeping"]), "analytics.view")).toBe("/admin/housekeeping?denied=analytics.view");
    expect(homeFor(new Set())).toBe("/admin/no-access");
  });
});

describe("audit wording", () => {
  it("reads as a sentence with before and after", () => {
    expect(auditTitle("staff.permission_changed")).toBe("Staff permission changed");
    expect(auditDetail({ price: 5800, name: "Villa" }, { price: 6000, name: "Villa" })).toBe("price: 5800 → 6000");
    expect(auditDetail(null, { active: true })).toBe("active: on");
  });
});
