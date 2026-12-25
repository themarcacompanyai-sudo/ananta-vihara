import { addDays, dayOfWeek } from "@/lib/dates";
import type { ArticleType } from "@/lib/blog-studio";

export const CADENCES = { daily: "1 per day", "3_per_week": "3 per week", "2_per_week": "2 per week", weekly: "1 per week" } as const;
export type Cadence = keyof typeof CADENCES;

/** The weekdays articles go live on (0 is Sunday). */
const DAYS: Record<Cadence, number[]> = { daily: [0, 1, 2, 3, 4, 5, 6], "3_per_week": [1, 3, 5], "2_per_week": [2, 5], weekly: [1] };

/** The next publishing day after today that no other article has taken. */
export function nextSlot(cadence: Cadence, today: string, taken: readonly string[]): string {
  let d = addDays(today, 1);
  while (!DAYS[cadence].includes(dayOfWeek(d)) || taken.includes(d)) d = addDays(d, 1);
  return d;
}

/** Search queries that read as a question. */
export const isQuestion = (q: string) => /\?$|^(how|what|when|where|which|who|why|is|are|can|do|does|should|could|will)\b|\b(timings?|closing time|opening time|distance|route|how far|best time)\b/i.test(q.trim());

/** "nava tirupati timings" → "Nava tirupati timings?" */
export const asQuestion = (q: string) => {
  const s = q.trim().replace(/\s+/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1) + (s.endsWith("?") ? "" : "?");
};

export function guessArticle(question: string): { articleType: ArticleType; category: string } {
  const q = question.toLowerCase();
  if (/festival|garuda sevai|ekadasi|brahmotsavam|margazhi/.test(q)) return { articleType: "festival-guide", category: "festival-guides" };
  if (/one day|in a day|itinerary|order|route|yatra|cover all|circuit/.test(q)) return { articleType: "pilgrimage-itinerary", category: "pilgrimage-guides" };
  if (/distance|how far|reach|bus|train|airport|drive|taxi|parking|by car/.test(q)) return { articleType: "travel-planning", category: "travel-tips" };
  if (/stay|room|hotel|villa|check-?in/.test(q)) return { articleType: "visitor-information", category: "travel-tips" };
  if (/temple|perumal|kovil|koil|darshan|tirupati|tirupathi|kailayam|kailasam/.test(q)) return { articleType: "temple-guide", category: "temple-guides" };
  return { articleType: "travel-planning", category: "travel-tips" };
}
