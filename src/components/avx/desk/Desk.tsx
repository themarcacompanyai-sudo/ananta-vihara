"use client";

import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { DeskSetup } from "@/server/console/bookings";
import { useConsole } from "../kit";
import { BookingDrawer } from "./BookingDrawer";
import { NewBooking, type NewBookingStart } from "./NewBooking";
import { ShareLink } from "./ShareLink";

const ImportBookings = dynamic(() => import("./ImportBookings").then((m) => m.ImportBookings), { ssr: false });

export interface DeskCan {
  manage: boolean;
  collect: boolean;
  cancel: boolean;
  idProofs: boolean;
}

interface Desk {
  can: DeskCan;
  openBooking: (id: string) => void;
  newBooking: (start?: NewBookingStart) => void;
  shareLink: () => void;
  importBookings: () => void;
}

const DeskContext = createContext<Desk | null>(null);

/** Opens a booking, a new booking or a share link from any admin page. */
export function useDesk(): Desk {
  const d = useContext(DeskContext);
  if (!d) throw new Error("useDesk needs DeskProvider");
  return d;
}

type Layer = { kind: "new"; start: NewBookingStart } | { kind: "share" } | { kind: "import" } | null;

export function DeskProvider({ can, children }: { can: DeskCan; children: ReactNode }) {
  const { run } = useConsole();
  const [booking, setBooking] = useState<string | null>(null);
  const [layer, setLayer] = useState<Layer>(null);
  const [setup, setSetup] = useState<DeskSetup | null>(null);
  const path = usePathname();

  const withSetup = useCallback(
    async (next: Layer) => {
      const s = await run<DeskSetup>("desk.setup", {}, undefined, { refresh: false });
      if (!s) return;
      setSetup(s);
      setLayer(next);
    },
    [run],
  );

  const desk = useMemo<Desk>(
    () => ({
      can,
      openBooking: setBooking,
      newBooking: (start = {}) => void withSetup({ kind: "new", start }),
      shareLink: () => void withSetup({ kind: "share" }),
      importBookings: () => setLayer({ kind: "import" }),
    }),
    [can, withSetup],
  );

  // ?open=AV-… opens that booking, so links from messages and other pages land on it.
  useEffect(() => {
    const url = new URL(window.location.href);
    const reference = url.searchParams.get("open");
    if (!reference) return;
    url.searchParams.delete("open");
    window.history.replaceState(null, "", url);
    void run<{ id: string }>("booking.find", { reference }, undefined, { refresh: false }).then((b) => b && setBooking(b.id));
  }, [path, run]);

  const close = () => setLayer(null);
  return (
    <DeskContext value={desk}>
      {children}
      {booking && <BookingDrawer key={booking} id={booking} can={can} onClose={() => setBooking(null)} />}
      {layer?.kind === "new" && setup && <NewBooking setup={setup} start={layer.start} canCollect={can.collect} onClose={close} onCreated={setBooking} />}
      {layer?.kind === "share" && setup && <ShareLink setup={setup} onClose={close} />}
      {layer?.kind === "import" && <ImportBookings onClose={close} />}
    </DeskContext>
  );
}
