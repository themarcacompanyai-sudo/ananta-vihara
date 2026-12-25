import type { IconName } from "@/components/avx/Icon";

/** Turns an audit entry's code ("booking.checked_in") into words, an icon and a tint. */

const KINDS: [prefix: string, icon: IconName, tint: string][] = [
  ["booking", "book", "--blue-s"], ["import", "upload", "--blue-s"], ["inventory", "cal", "--sandal"], ["payment", "rupee", "--green-s"], ["refund", "rupee", "--lotus"], ["invoice", "card", "--green-s"],
  ["room", "bed", "--sandal"], ["rate", "bed", "--sandal"], ["housekeeping", "broom", "--mist"], ["guest", "users", "--mist"], ["id_proof", "shield", "--lotus"], ["staff", "shield", "--mist"],
  ["article", "spark", "--saffron-s"], ["ai", "spark", "--saffron-s"], ["seo", "spark", "--saffron-s"], ["website", "edit", "--lotus"], ["cinematic", "play", "--lotus"], ["media", "upload", "--lotus"],
  ["social", "grid", "--saffron-s"], ["planner", "map", "--saffron-s"], ["lead", "funnel", "--blue-s"], ["ads", "chart", "--blue-s"], ["automation", "bolt", "--green-s"], ["settings", "gear", "--mist"], ["temple", "temple", "--sandal"], ["festival", "star", "--sandal"],
];

export function auditLook(action: string): { icon: IconName; tint: string } {
  const hit = KINDS.find(([p]) => action.startsWith(p));
  return { icon: hit?.[1] ?? "edit", tint: hit?.[2] ?? "--mist" };
}

export function auditTitle(action: string): string {
  const words = action.replace(/[._]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const show = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "empty";
  if (typeof v === "boolean") return v ? "on" : "off";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > 60 ? s.slice(0, 60) + "…" : s;
};

/** "Weekend price: 5800 → 6000 · Name: Villa", from the recorded before and after values. */
export function auditDetail(before: unknown, after: unknown): string {
  const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const a = obj(after);
  const b = obj(before);
  const parts = Object.keys({ ...b, ...a })
    .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]) || !(k in b))
    .slice(0, 4)
    .map((k) => {
      const label = k.replace(/_/g, " ");
      if (k in b && k in a) return `${label}: ${show(b[k])} → ${show(a[k])}`;
      return `${label}: ${show(k in a ? a[k] : b[k])}`;
    });
  return parts.join(" · ");
}
