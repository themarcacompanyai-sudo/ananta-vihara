import type { Locale } from "@/lib/i18n";
import type { AvCopy } from "@/components/av/copy";

/** Published changes to the built-in website text: a dotted path ("hero.slides.0.title") to its new words. */
export type CopyOverrides = Partial<Record<Locale, Record<string, string>>>;

type Node = string | Node[] | { [k: string]: Node };

/** Every piece of text with its dotted path. */
export function copyLeaves(node: unknown, path = ""): [path: string, text: string][] {
  const n = node as Node;
  if (typeof n === "string") return [[path, n]];
  return Object.entries(n).flatMap(([k, v]) => copyLeaves(v, path ? `${path}.${k}` : k));
}

/** The text with its published changes. Unknown paths are ignored, so an old change can never break a page. */
export function withCopy<T>(base: T, changes?: Record<string, string>): T {
  if (!changes || !Object.keys(changes).length) return base;
  const walk = (n: Node, path: string): Node => {
    if (typeof n === "string") return typeof changes[path] === "string" ? changes[path] : n;
    if (Array.isArray(n)) return n.map((x, i) => walk(x, path ? `${path}.${i}` : String(i)));
    return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, walk(v, path ? `${path}.${k}` : k)]));
  };
  return walk(base as Node, "") as T;
}

const placeholders = (s: string) => new Set(s.match(/\{\w+\}/g) ?? []);

/** What is wrong with new text for a place, or null when it is fine. */
export function copyProblem(original: string, next: string): string | null {
  if (!next.trim()) return "Text can't be empty";
  if (next.length > 1500) return "Text is too long (1,500 characters at most)";
  if (/<(?!\/?em>)/i.test(next) || (/<\/?em>/i.test(next) && !/<em>/.test(original))) return "HTML isn't allowed here";
  const known = placeholders(original);
  const odd = [...placeholders(next)].find((p) => !known.has(p));
  return odd ? `${odd} isn't filled in here${known.size ? `. You can use ${[...known].join(", ")}` : ""}` : null;
}

export interface CopyField { path: string; label: string }
export interface CopySection { id: string; title: string; fields: CopyField[]; group: "main" | "labels" }

const WORDS: Record<string, string> = {
  eyebrow: "Eyebrow", title: "Title", titleEm: "Title, coloured part", text: "Text", text1: "Paragraph 1", text2: "Paragraph 2", cap: "Photo caption", tag: "Photo tag", cta: "Button", tab: "Tab name", h1: "Page title for search engines",
  note: "Note", foot: "Note under the table", tirupatiText: "Nava Tirupati text", kailayamText: "Nava Kailayam text", tirupati: "Nava Tirupati tab", kailayam: "Nava Kailayam tab", whatsappMsg: "WhatsApp message", planMsg: "WhatsApp message", askMsg: "WhatsApp message", lead: "Introduction",
};
const nice = (k: string) => WORDS[k] ?? k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).toLowerCase().replace(/^./, (c) => c.toUpperCase());

/** The website text arranged the way the page shows it, for the Website content screen. */
export function copySections(en: AvCopy): CopySection[] {
  const out: CopySection[] = [];
  const at = (path: string): unknown => path.split(".").reduce<unknown>((n, k) => (n as Record<string, unknown>)[k], en);
  const add = (id: string, title: string, paths: string[], label?: (path: string, i: number) => string, group: CopySection["group"] = "main") => {
    const fields = paths.flatMap((p) => copyLeaves(at(p), p).map(([path]) => path));
    out.push({ id, title, group, fields: fields.map((path, i) => ({ path, label: label ? label(path, i) : nice(path.split(".").at(-1)!) })) });
  };
  const keys = (p: string, skip: string[] = []) => Object.keys(at(p) as object).filter((k) => !skip.includes(k)).map((k) => `${p}.${k}`);

  add("announce", "Announcement bar", ["announce"], (_, i) => `Message ${i + 1}`);
  en.hero.slides.forEach((_, i) => add(`hero-${i}`, `Hero slide ${i + 1}`, ["eyebrow", "title", "text", "cta", "tab", "cap", "tag"].map((k) => `hero.slides.${i}.${k}`)));
  add("about", "About", ["title", "titleEm", "text1", "text2", "eyebrow", "note"].map((k) => `about.${k}`));
  add("stays", "Rooms section", ["title", "titleEm", "text", "eyebrow"].map((k) => `stays.${k}`));
  add("mates", "Who stays with us", ["mates"], (p) => `Card ${+p.split(".")[1] + 1} · ${p.endsWith("title") ? "Title" : "Text"}`);
  add("map", "Satellite temple map", ["title", "titleEm", "text", "eyebrow", "note"].map((k) => `map.${k}`));
  add("guide", "Temple guide", ["title", "titleEm", "tirupati", "tirupatiText", "kailayam", "kailayamText", "foot", "eyebrow", "plan", "planMsg"].map((k) => `guide.${k}`));
  add("amenities", "Amenities", ["amenities.title", "amenities.titleEm", "amenities.tiles", "amenities.eyebrow"], (p) => {
    const [, , tile, kind, row, part] = p.split(".");
    if (tile === undefined) return nice(p.split(".")[1]);
    return kind === "title" ? `Card ${+tile + 1} · Title` : `Card ${+tile + 1} · Item ${+row + 1}${part === "0" ? "" : " text"}`;
  });
  add("backyard", "Backyard & closest stay", ["backyardTitle", "backyardText", "closestTitle", "closestText"].map((k) => `amenities.${k}`), (p) => ({ backyardTitle: "Backyard title", backyardText: "Backyard text", closestTitle: "Closest stay title", closestText: "Closest stay text" })[p.split(".")[1]]!);
  add("nearby", "Nearby places", ["nearby.title", "nearby.titleEm", "nearby.eyebrow", "nearby.places"], (p) => { const [, k, i, part] = p.split("."); return k === "places" ? `Place ${+i + 1} · ${{ name: "Name", tag: "Tag", text: "Text" }[part]}` : nice(k); });
  add("reviews", "Guest reviews", ["title", "titleEm", "eyebrow", "badge"].map((k) => `reviews.${k}`));
  en.faq.items.forEach(([question], i) => add(`faq-${i}`, `FAQ · ${question}`, [`faq.items.${i}`], (_, j) => (j ? "Answer" : "Question")));
  add("faq", "FAQ heading", ["title", "titleEm", "text", "eyebrow", "ask", "rulesTitle"].map((k) => `faq.${k}`));
  add("contact", "Contact", ["title", "titleEm", "lead", "formTitle", "note", "sent", "messagePh"].map((k) => `contact.${k}`), (p) => ({ formTitle: "Form title", sent: "Thank-you message", messagePh: "Message box hint" })[p.split(".")[1]] ?? nice(p.split(".")[1]));
  add("footer", "Footer", keys("footer"), (p) => (p === "footer.tag" ? "Tagline" : nice(p.split(".")[1])));
  add("nav", "Menu", keys("nav"), undefined, "labels");
  add("mbar", "Phone bottom bar", ["mbar"], undefined, "labels");
  add("marquee", "Moving strip", ["marquee"], (_, i) => `Word ${i + 1}`, "labels");
  add("bk", "Booking pop-up", ["bk"], (p) => p.split(".").slice(1).map((k) => (/^\d+$/.test(k) ? String(+k + 1) : nice(k))).join(" "), "labels");
  add("gallery", "Photo gallery", ["gallery"], undefined, "labels");
  const used = new Set(out.flatMap((s) => s.fields.map((f) => f.path)));
  const rest = copyLeaves(en).map(([p]) => p).filter((p) => !used.has(p));
  if (rest.length) out.push({ id: "other", title: "Buttons and small labels", group: "labels", fields: rest.map((path) => ({ path, label: path.split(".").map((k) => (/^\d+$/.test(k) ? String(+k + 1) : nice(k))).join(" · ") })) });
  return out;
}
