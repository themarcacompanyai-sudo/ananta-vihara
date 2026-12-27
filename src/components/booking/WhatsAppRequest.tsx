"use client";

import { useEffect } from "react";
import { MessageCircle } from "lucide-react";

/** The WhatsApp button on a requested booking. With ?send=1 it opens WhatsApp by itself, once. */
export function WhatsAppRequest({ href, label }: { href: string; label: string }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("send")) return;
    // Removed first, so coming back from WhatsApp or refreshing does not open it again.
    url.searchParams.delete("send");
    window.history.replaceState(window.history.state, "", url);
    window.location.assign(href);
  }, [href]);
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-saffron">
      <MessageCircle size={16} /> {label}
    </a>
  );
}
