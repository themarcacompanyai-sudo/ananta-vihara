import { describe, expect, it } from "vitest";
import { siteAddress } from "@/server/env";

const vercel = { VERCEL: "1", VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "anantavihara.com", VERCEL_URL: "ananta-abc.vercel.app" };

describe("the site's own address", () => {
  it("uses the address that was set", () => {
    expect(siteAddress({ ...vercel, APP_URL: "https://anantavihara.com" })).toBe("https://anantavihara.com");
    expect(siteAddress({ APP_URL: "http://localhost:3000" })).toBe("http://localhost:3000");
  });
  it("never publishes localhost from Vercel", () => {
    expect(siteAddress(vercel)).toBe("https://anantavihara.com");
    expect(siteAddress({ ...vercel, APP_URL: "http://localhost:3000" })).toBe("https://anantavihara.com");
  });
  it("gives a preview its own address", () => {
    expect(siteAddress({ ...vercel, VERCEL_ENV: "preview" })).toBe("https://ananta-abc.vercel.app");
  });
  it("leaves the default alone elsewhere", () => {
    expect(siteAddress({})).toBeUndefined();
  });
});
