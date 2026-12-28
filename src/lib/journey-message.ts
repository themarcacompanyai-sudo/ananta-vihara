import { JCOPY, put, rupees } from "@/components/journey/copy";
import { formatDate } from "./dates";
import type { Journey } from "./domain/journey";
import type { PlanGuest } from "./domain/plan-guest";
import type { TripLocale } from "./domain/trip";

/**
 * A guest's plan as a WhatsApp message: who, when, and each day's temples. The hour-by-hour plan stays
 * behind the link, because a long Tamil text would not fit in a WhatsApp link.
 */
export function planMessage(o: { locale: TripLocale; guest: PlanGuest; code: string; people: number; days: { date: string | null; temples: string[] }[]; total?: number; url?: string }): string {
  const c = JCOPY[o.locale];
  const day = (d: string) => formatDate(d, o.locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return [
    c.waHello,
    "",
    `${c.planNo}: ${o.code}`,
    `${c.waName}: ${o.guest.name.trim()}`,
    `${c.who.phone}: ${o.guest.phone.trim()}`,
    `${c.travellers}: ${o.people}`,
    "",
    ...o.days.map((d, i) => `*${put(c.day, { n: i + 1 })}${d.date ? ` · ${day(d.date)}` : ""}*\n${d.temples.join(", ") || c.noTemples}`),
    ...(o.total ? ["", `${c.costs}: ${rupees(o.total)}`] : []),
    ...(o.url ? ["", `${c.waFull}: ${o.url}`] : []),
  ].join("\n");
}

export const journeyDays = (j: Journey) => j.days.map((d) => ({ date: d.date, temples: d.temples }));
