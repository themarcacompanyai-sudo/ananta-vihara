import { describe, it, expect } from "vitest";
import { fields, parseBlog } from "@/server/ai/blog";

const data = {
  ...Object.fromEntries(
    fields.map((k) => [k, k.endsWith("_ta") ? "பயணம்" : "Travel"]),
  ),
  links: ["/temples", "/temples"],
};
describe("Claude blog validation", () => {
  it("accepts Markdown fenced JSON and deduplicates suggestions", () => {
    const result = parseBlog(
      "```json\n" + JSON.stringify(data) + "\n```",
      false,
    );
    expect(result.links).toEqual(["/temples"]);
    expect(result.copy.cover_alt_en).toBe("");
    expect(result.copy.body_ta).toBe("பயணம்");
  });
  it.each([
    { links: ["/admin"] },
    { body_ta: "English" },
    { body_en: "[link](/admin)" },
    { seo_title_en: "" },
    { body_en: "https://example.test" },
    { title_en: "<script>" },
  ])("rejects unsupported output %j", (patch) =>
    expect(() =>
      parseBlog(JSON.stringify({ ...data, ...patch }), true),
    ).toThrow(),
  );
  it("reports missing evidence", () =>
    expect(() => parseBlog('{"insufficient":true}', false)).toThrow(
      /verified facts/,
    ));
});
