"use client";

import { useEffect } from "react";
import { track } from "./PageViewTracker";

export function TrackView({ event, id }: { event: "room_view" | "article_view" | "temple_view" | "festival_view"; id: string }) {
  useEffect(() => track(event, { id }), [event, id]);
  return null;
}
