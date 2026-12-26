"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { CarFront, Coffee, House, Landmark, Utensils, type LucideIcon } from "lucide-react";
import { PhotoCredits } from "@/components/av/PhotoCredits";
import { templePhoto } from "@/components/av/temple-photos";
import { clock, lasts, type PlanItem, type TripLocale, type TripPlan } from "@/lib/domain/trip";
import { START_ICONS } from "./StartPicker";

const KIND_ICONS: Record<PlanItem["kind"], LucideIcon> = { travel: CarFront, stay: House, food: Utensils, break: Coffee, temple: Landmark };

/** The plan as a road to follow from top to bottom: every stop on it, and the drive between stops. */
export function RoadMap({ plan, locale, dayName, dayNote, cut, credits }: { plan: TripPlan; locale: TripLocale; dayName: (i: number) => string; dayNote: (temples: number, driving: number) => string; cut: (x: PlanItem) => ReactNode; credits: string }) {
  const Start = START_ICONS[plan.start];
  const photos = new Map(plan.days.flat().filter((x) => templePhoto(x.slug)).map((x) => [x.slug!, x.txt]));
  return (
    <div className="rmap">
      {plan.days.map((day, d) => (
        <section key={d}>
          <h4 className="rmap__sign">
            {dayName(d)}
            <small>{dayNote(day.filter((x) => x.kind === "temple").length, day.reduce((n, x) => n + (x.mins ?? 0), 0))}</small>
          </h4>
          <ol className="rmap__road">
            {day.map((x, k) => {
              const last = k === day.length - 1;
              const ends = (d === 0 && k === 0) || (d === plan.days.length - 1 && last);
              const I = x.kind === "travel" && ends ? Start : KIND_ICONS[x.kind];
              const photo = x.kind === "temple" ? templePhoto(x.slug) : null;
              const drive = day[k + 1]?.mins;
              return (
                <li key={k} className={`rmap__stop rmap__stop--${x.kind}${k % 2 ? " is-right" : ""}`}>
                  {!last && (
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                      {["rmap__tar", "rmap__line"].map((c) => (
                        <path key={c} className={c} vectorEffect="non-scaling-stroke" d={k % 2 ? "M72 0C72 50 28 50 28 100" : "M28 0C28 50 72 50 72 100"} />
                      ))}
                    </svg>
                  )}
                  <span className="rmap__pin">{photo ? <Image src={photo} alt="" width={120} height={120} sizes="64px" /> : <I aria-hidden />}</span>
                  <div className="rmap__card">
                    <time>{clock(x.m, locale)}</time>
                    <b>{x.txt}</b>
                    {cut(x)}
                    {x.sub && <small>{x.sub}</small>}
                  </div>
                  {drive ? (
                    <span className="rmap__drive">
                      <CarFront aria-hidden />
                      {lasts(drive, locale)}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <PhotoCredits label={credits} photos={[...photos].map(([slug, name]) => ({ slug, name }))} />
    </div>
  );
}
