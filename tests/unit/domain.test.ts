import { describe, expect, it } from "vitest";
import { addDays, daysBetween, eachNight, isIsoDate, istInstant, todayIST } from "@/lib/dates";
import { canTransition, derivePaymentStatus, nextStatuses } from "@/lib/domain/booking-status";
import { canAssignRole, hasPermission, PERMISSIONS, ROLE_PERMISSIONS } from "@/lib/domain/rbac";
import { articleTransition, availableActions, readingMinutes, slugify, statusAfterEdit } from "@/lib/domain/article-workflow";
import { verifyCheckoutSignature, verifyWebhookSignature } from "@/server/payments/razorpay";
import { hmacSha256Hex } from "@/server/crypto";

describe("dates (Asia/Kolkata)", () => {
  it("validates calendar dates strictly", () => {
    expect(isIsoDate("2027-02-28")).toBe(true);
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("2027-2-1")).toBe(false);
  });
  it("computes nights across month and year boundaries", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(eachNight("2026-12-31", "2027-01-02")).toEqual(["2026-12-31", "2027-01-01"]);
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("uses IST for 'today' and local times", () => {
    expect(todayIST(new Date("2027-01-09T18:29:00Z"))).toBe("2027-01-09");
    expect(todayIST(new Date("2027-01-09T18:30:00Z"))).toBe("2027-01-10");
    expect(istInstant("2027-01-10", "12:00").toISOString()).toBe("2027-01-10T06:30:00.000Z");
  });
});

describe("booking state machine", () => {
  it("only allows valid transitions", () => {
    expect(canTransition("pending_payment", "confirmed")).toBe(true);
    expect(canTransition("confirmed", "checked_in")).toBe(true);
    expect(canTransition("checked_in", "cancelled")).toBe(false);
    expect(canTransition("cancelled", "confirmed")).toBe(false);
    expect(nextStatuses("checked_out")).toEqual([]);
  });
  it("derives payment status", () => {
    expect(derivePaymentStatus(1000, 0, 0)).toBe("unpaid");
    expect(derivePaymentStatus(1000, 300, 0)).toBe("partially_paid");
    expect(derivePaymentStatus(1000, 1000, 0)).toBe("paid");
    expect(derivePaymentStatus(1000, 300, 100)).toBe("partially_refunded");
    expect(derivePaymentStatus(1000, 300, 300)).toBe("refunded");
  });
});

describe("RBAC", () => {
  it("keeps receptionists away from finance, staff and settings", () => {
    for (const p of ["payments.view", "payments.record", "refunds.manage", "finance.reports", "staff.manage", "settings.manage", "audit.view"] as const) {
      expect(hasPermission(["receptionist"], p)).toBe(false);
    }
    expect(hasPermission(["receptionist"], "frontdesk.checkin")).toBe(true);
  });
  it("gives super admins everything", () => {
    expect(ROLE_PERMISSIONS.super_admin.length).toBe(PERMISSIONS.length);
  });
  it("limits who can grant privileged roles", () => {
    expect(canAssignRole(["administrator"], "manager")).toBe(true);
    expect(canAssignRole(["administrator"], "super_admin")).toBe(false);
    expect(canAssignRole(["manager"], "receptionist")).toBe(false);
    expect(canAssignRole(["super_admin"], "administrator")).toBe(true);
  });
  it("unknown roles grant nothing", () => {
    expect(hasPermission(["guest", "hacker"], "dashboard.view")).toBe(false);
  });
});

describe("article workflow", () => {
  it("cannot publish without approval", () => {
    expect(articleTransition("generated", "publish")).toBeNull();
    expect(articleTransition("pending_review", "publish")).toBeNull();
    expect(articleTransition("generated", "submit")).toBe("pending_review");
    expect(articleTransition("pending_review", "approve")).toBe("approved");
    expect(articleTransition("approved", "schedule")).toBe("scheduled");
    expect(articleTransition("scheduled", "publish")).toBe("published");
  });
  it("sends approved content back to review after edits", () => {
    expect(statusAfterEdit("approved")).toBe("pending_review");
    expect(availableActions("published")).toContain("unpublish");
  });
  it("slugifies and estimates reading time", () => {
    expect(slugify("Nava Tirupati: A Pilgrim's Guide!")).toBe("nava-tirupati-a-pilgrim-s-guide");
    expect(readingMinutes("word ".repeat(1000))).toBe(5);
  });
});

describe("Razorpay signatures", () => {
  it("verifies checkout and webhook HMACs and rejects tampering", () => {
    const sig = hmacSha256Hex("secret", "order_1|pay_1");
    expect(verifyCheckoutSignature("order_1", "pay_1", sig, "secret")).toBe(true);
    expect(verifyCheckoutSignature("order_1", "pay_2", sig, "secret")).toBe(false);
    const body = '{"event":"payment.captured"}';
    expect(verifyWebhookSignature(body, hmacSha256Hex("wh", body), "wh")).toBe(true);
    expect(verifyWebhookSignature(body + " ", hmacSha256Hex("wh", body), "wh")).toBe(false);
  });
});
