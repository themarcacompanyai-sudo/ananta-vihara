"use client";

import { TripPlanner, type TripStay } from "@/components/trip/TripPlanner";
import { openBooking } from "@/components/av/AvRuntime";
import { IconSprite } from "@/components/avx/Icon";
import { Toaster } from "@/components/avx/kit";
import type { PlanStyle, Question, TripLocale } from "@/lib/domain/trip";

export function PublicTrip(p: { questions: Question[]; style: PlanStyle; today: string; photos: string[]; locale: TripLocale; heading: { title: string; text: string } }) {
  const book = ({ planId, ...stay }: TripStay) => {
    void fetch("/api/v1/trip", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ planId }) }).catch(() => undefined);
    openBooking({ ...stay, planId });
  };
  return (
    <div className="avx trip-public">
      <IconSprite />
      <TripPlanner {...p} onBook={book} />
      <Toaster />
    </div>
  );
}
