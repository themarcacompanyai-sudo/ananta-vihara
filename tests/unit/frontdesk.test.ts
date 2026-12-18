import { describe, expect, it } from "vitest";
import { frontDeskDateError } from "@/server/services/bookings";

describe("frontDeskDateError", () => {
  const b = { check_in: "2027-02-10", check_out: "2027-02-12" };
  it("refuses check-in before the stay", () => expect(frontDeskDateError(b, "checked_in", "2027-02-09")).toMatch(/Check-in/));
  it("allows check-in on arrival day and during the stay", () => {
    expect(frontDeskDateError(b, "checked_in", "2027-02-10")).toBeNull();
    expect(frontDeskDateError(b, "checked_in", "2027-02-11")).toBeNull();
  });
  it("refuses check-in on or after the check-out date", () => expect(frontDeskDateError(b, "checked_in", "2027-02-12")).not.toBeNull());
  it("refuses a no-show before arrival day", () => {
    expect(frontDeskDateError(b, "no_show", "2027-02-09")).not.toBeNull();
    expect(frontDeskDateError(b, "no_show", "2027-02-10")).toBeNull();
  });
  it("does not restrict check-out or confirmation", () => {
    expect(frontDeskDateError(b, "checked_out", "2027-01-01")).toBeNull();
    expect(frontDeskDateError(b, "confirmed", "2027-01-01")).toBeNull();
  });
});
