"use client";

import { JourneyExperience } from "@/components/journey/JourneyExperience";
import { JCOPY, put } from "@/components/journey/copy";
import { RoadMap } from "@/components/trip/RoadMap";
import { IconSprite } from "@/components/avx/Icon";
import { Toaster } from "@/components/avx/kit";
import { addDays, formatDate } from "@/lib/dates";
import { lasts, type TripPlan } from "@/lib/domain/trip";
import type { Journey } from "@/lib/domain/journey";

export function SharedJourney({ plan, ...p }: { plan: TripPlan; journey: Journey; token: string; saved: boolean; saveNow: boolean; owner?: { name: string }; code: string }) {
  const { locale } = p.journey;
  const c = JCOPY[locale];
  return (
    <div className="avx trip-public">
      <IconSprite />
      <JourneyExperience {...p}>
        <RoadMap
          plan={plan}
          locale={locale}
          credits={c.credits}
          cut={() => null}
          dayName={(i) => `${put(c.day, { n: i + 1 })} · ${formatDate(addDays(plan.arrival, i), locale, { weekday: "short", day: "numeric", month: "short" })}`}
          dayNote={(n, m) => [n === 1 ? c.temple : put(c.temples, { n }), m > 0 && put(c.driving, { t: lasts(m, locale) })].filter(Boolean).join(" · ")}
        />
      </JourneyExperience>
      <Toaster />
    </div>
  );
}
