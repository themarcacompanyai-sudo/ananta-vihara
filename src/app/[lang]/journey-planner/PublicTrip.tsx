"use client";

import { TripPlanner, type TripExtras, type TripStay } from "@/components/trip/TripPlanner";
import { JourneyExperience } from "@/components/journey/JourneyExperience";
import { openBooking } from "@/components/av/AvRuntime";
import { IconSprite } from "@/components/avx/Icon";
import { Toaster } from "@/components/avx/kit";
import type { PlanStyle, Question, TripLocale } from "@/lib/domain/trip";

export function PublicTrip({ whatsapp, ...p }: { questions: Question[]; style: PlanStyle; today: string; photos: string[]; locale: TripLocale; heading: { title: string; text: string }; extras: TripExtras; /** The property's WhatsApp number. */ whatsapp: string }) {
  const book = ({ planId, ...stay }: TripStay) => {
    void fetch("/api/v1/trip", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ planId }) }).catch(() => undefined);
    openBooking({ ...stay, planId });
  };
  return (
    <div className="avx trip-public">
      <IconSprite />
      <TripPlanner {...p} onBook={book} around={(trip, plan, guest) => (trip.journey ? <JourneyExperience key={trip.token} journey={trip.journey} token={trip.token} owner={guest ?? undefined} code={trip.code} whatsapp={whatsapp}>{plan}</JourneyExperience> : plan)} />
      <Toaster />
    </div>
  );
}
