import { describe, expect, it } from "vitest";
import { ADVANCE_TEXT, bodyWords, canReply, CONFIRMATION_TEXT, fillBody, metaBody, STAFF_BOOKING_TEXT, waNumber, waReason } from "@/lib/domain/whatsapp";

describe("WhatsApp message wording", () => {
  it("turns our wording into Meta's form and never ends or starts with a changing word", () => {
    expect(metaBody("Hi {name}, pay here: {link}")).toEqual({ body: "Hi {{name}}, pay here: {{link}}\nAnanta Vihara, Thirukolur", error: null });
    expect(metaBody("Call {phone}.").body).toBe("Call {{phone}}.\nAnanta Vihara, Thirukolur");
    expect(metaBody("{name}, thank you for staying").body).toBe("Vanakkam! {{name}}, thank you for staying");
    expect(metaBody("Thank you, {name}! Your stay is paid.").body).toBe("Thank you, {{name}}! Your stay is paid.");
  });
  it("explains wording Meta would refuse", () => {
    expect(metaBody("Hi {nmae}, welcome").error).toContain("{nmae}");
    expect(metaBody("Hi {name} {room} welcome").error).toContain("Put a word between");
    expect(metaBody("a ".repeat(600)).error).toContain("1,024");
    expect(metaBody("  ").error).toContain("empty");
  });
  it("has built-in messages Meta can accept, none of them asking for ID papers", () => {
    for (const t of [CONFIRMATION_TEXT, ADVANCE_TEXT, STAFF_BOOKING_TEXT]) {
      expect(metaBody(t).error).toBeNull();
      expect(t).not.toMatch(/\bID\b/);
    }
  });
  it("fills words the way they are sent: one line, never empty", () => {
    expect(fillBody("Hi {{name}}: {{link}}!", { name: " Anu\n  R " })).toBe("Hi Anu R: -!");
    expect(bodyWords("{{a}} and {{b}} and {{a}}")).toEqual(["a", "b"]);
  });
});

describe("numbers, time limit and reasons", () => {
  it("adds India's code only to ten-digit numbers", () => {
    expect(["86086 15550", "+91 86086 15550", "086086 15550", "+44 7700 900123", "0044 7700 900123", "12345", null].map(waNumber))
      .toEqual(["918608615550", "918608615550", "918608615550", "447700900123", "447700900123", null, null]);
  });
  it("allows replies for 24 hours", () => {
    const now = Date.now();
    expect([canReply(new Date(now - 23 * 3_600_000), now), canReply(new Date(now - 25 * 3_600_000), now), canReply(null, now)]).toEqual([true, false, false]);
  });
  it("explains known errors and repeats unknown ones", () => {
    expect(waReason(131030, "x")).toContain("API Setup");
    expect(waReason(99999, "(#99999) Something odd")).toBe("Something odd");
  });
});
