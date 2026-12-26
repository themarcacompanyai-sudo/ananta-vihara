"use client";

import { BusFront, CarFront, House, Plane, TrainFront, type LucideIcon } from "lucide-react";
import { ARRIVALS, STARTS, lasts, say, startOf, startPoints, withStart, type Answers, type StartKind, type TripLocale } from "@/lib/domain/trip";

export const START_ICONS: Record<StartKind, LucideIcon> = { airport: Plane, station: TrainFront, busto: BusFront, home: CarFront, stay: House };
const COPY = {
  en: { title: "Where does your trip start?", which: { airport: "Which airport?", station: "Which railway station?", busto: "Which bus stand?" }, far: "{km} km · {t} to the stay" },
  ta: { title: "உங்கள் பயணம் எங்கிருந்து தொடங்குகிறது?", which: { airport: "எந்த விமான நிலையம்?", station: "எந்த ரயில் நிலையம்?", busto: "எந்தப் பேருந்து நிலையம்?" }, far: "தங்குமிடத்திற்கு {km} கி.மீ · {t}" },
};

/** Airport, railway station, bus stand, their own place, or already at the villa. */
export function StartPicker({ answers, onChange, locale }: { answers: Answers; onChange: (a: Answers) => void; locale: TripLocale }) {
  const c = COPY[locale];
  const kind = startOf(answers);
  const points = startPoints(kind);
  const which = kind === "home" || kind === "stay" ? null : c.which[kind];
  return (
    <div className="start">
      <fieldset>
        <legend>{c.title}</legend>
        <div className="start__kinds">
          {(Object.keys(STARTS) as StartKind[]).map((k) => {
            const I = START_ICONS[k];
            return (
              <label key={k} className="start__kind">
                <input type="radio" name="trip-start" value={k} checked={k === kind} onChange={() => onChange(withStart(answers, k))} />
                <I aria-hidden />
                <span>{say(STARTS[k], locale)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {which && (
        <fieldset>
          <legend>{which}</legend>
          <div className="start__points">
            {points.map((p) => (
              <label key={p} className="start__point">
                <input type="radio" name="trip-point" value={p} checked={(answers[kind] || points[0]) === p} onChange={() => onChange(withStart(answers, kind, p))} />
                <span>
                  <b>{say(p, locale)}</b>
                  <small>{c.far.replace("{km}", String(ARRIVALS[p].km)).replace("{t}", lasts(ARRIVALS[p].mins, locale))}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
