"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import type { CopyOverrides } from "@/lib/site-copy";
import { avCopy, type AvCopy } from "./copy";

const Changes = createContext<CopyOverrides>({});

/** Carries the published text changes to the header, booking pop-up and other browser code. */
export function CopyProvider({ changes, children }: { changes: CopyOverrides; children: ReactNode }) {
  return <Changes value={changes}>{children}</Changes>;
}

export function useCopy(locale: Locale): AvCopy {
  const changes = useContext(Changes);
  return useMemo(() => avCopy(locale, changes), [locale, changes]);
}
