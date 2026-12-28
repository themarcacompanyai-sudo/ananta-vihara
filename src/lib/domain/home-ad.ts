export type AdState = "showing" | "scheduled" | "ended" | "off";

/** Whether an ad is on the homepage on a given day (dates as YYYY-MM-DD, both ends included). */
export function adState(ad: { is_on: boolean; starts_on: string | null; ends_on: string | null }, today: string): AdState {
  if (ad.ends_on && ad.ends_on < today) return "ended";
  if (!ad.is_on) return "off";
  return ad.starts_on && ad.starts_on > today ? "scheduled" : "showing";
}
