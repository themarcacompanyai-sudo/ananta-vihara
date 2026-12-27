import { describe, expect, it } from "vitest";
import { avCopy, waLink } from "@/components/av/copy";
import { stayRequestMessage, waDigits, waLabel } from "@/lib/whatsapp-request";

const stay = {
  reference: "AV-TEST01",
  room: "Villa",
  checkIn: "2027-01-10",
  checkOut: "2027-01-12",
  guests: "3",
  name: "Local Guest",
  phone: "9000000000",
  arrival: "Evening (4–8 PM)",
  requests: "Ground floor please",
  totalPaise: 1_100_000,
};

describe("booking request on WhatsApp", () => {
  it("carries every detail the team needs to answer", () => {
    const m = stayRequestMessage(avCopy("en").bk, stay, "en");
    for (const part of ["AV-TEST01", "Stay: Villa", "Check-in: Sun, 10 Jan, 2027", "Check-out: Tue, 12 Jan, 2027", "Guests: 3", "Name: Local Guest", "Mobile: 9000000000", "Arrival: Evening", "Requests: Ground floor please", "11,000"]) expect(m).toContain(part);
    expect(new URL(waLink("+91 86086 25550", m)).searchParams.get("text")).toBe(m);
  });

  it("writes in Tamil, leaves out empty lines and shortens a very long note", () => {
    const m = stayRequestMessage(avCopy("ta").bk, { ...stay, arrival: "", requests: "அ".repeat(900) }, "ta");
    expect(m).toContain("முன்பதிவு எண்: AV-TEST01");
    expect(m).not.toContain("வருகை:");
    expect(m).toContain("அ".repeat(300) + "…");
    expect(waLink("+918608625550", m).length).toBeLessThan(6000);
  });

  it("always links to a full Indian number and shows that same number", () => {
    expect(waDigits("86086 25550")).toBe("918608625550");
    expect(waDigits("086086 25550")).toBe("918608625550");
    expect(waDigits("+91 86086 25550")).toBe("918608625550");
    expect(waLabel("+918608625550", ["+91 86086 15550", "+91 86086 25550"])).toBe("+91 86086 25550");
    expect(waLabel("+919000000000", ["+91 86086 15550"])).toBe("+919000000000");
  });
});
