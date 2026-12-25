"use client";

/** Shows a short confirmation in the corner. <Toaster /> in the admin shell listens for it. */
export function toast(message: string, tone: "ok" | "error" = "ok") {
  window.dispatchEvent(new CustomEvent("avx-toast", { detail: { message, tone } }));
}
