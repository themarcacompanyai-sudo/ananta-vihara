"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Link2, Mail, Share2 } from "lucide-react";
import { FacebookIcon } from "./BrandIcons";

const noop = () => () => {};

/**
 * Share an article: the device's share sheet where there is one, otherwise
 * WhatsApp, Facebook, X, email and copy-link. Plain links, no tracking scripts.
 */
export function ShareBar({ url, title, labels }: { url: string; title: string; labels: { share: string; copy: string; copied: string } }) {
  const [copied, setCopied] = useState(false);
  // Known only in the browser: false while rendering on the server and hydrating.
  const canShare = useSyncExternalStore(noop, () => "share" in navigator, () => false);
  const enc = encodeURIComponent;
  const links = [
    { name: "WhatsApp", href: `https://wa.me/?text=${enc(`${title} ${url}`)}`, icon: <WhatsAppGlyph /> },
    { name: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`, icon: <FacebookIcon size={16} /> },
    { name: "X", href: `https://x.com/intent/post?url=${enc(url)}&text=${enc(title)}`, icon: <span className="text-[0.95rem] leading-none font-bold">𝕏</span> },
    { name: "Email", href: `mailto:?subject=${enc(title)}&body=${enc(url)}`, icon: <Mail size={16} /> },
  ];
  const native = async () => {
    try {
      await navigator.share({ title, url });
    } catch {
      /* dismissed */
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      /* clipboard unavailable */
    }
  };
  const btn = "grid h-10 w-10 place-items-center border border-mist bg-white text-forest transition-colors hover:border-forest hover:bg-forest hover:text-white";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="eyebrow mr-2">{labels.share}</p>
      {canShare && (
        <button type="button" onClick={native} className={btn + " md:hidden"} aria-label={labels.share}>
          <Share2 size={16} />
        </button>
      )}
      {links.map((l) => (
        <a key={l.name} href={l.href} target="_blank" rel="noopener noreferrer" className={btn} aria-label={`${labels.share}: ${l.name}`} title={l.name}>
          {l.icon}
        </a>
      ))}
      <button type="button" onClick={copy} className={btn} aria-label={copied ? labels.copied : labels.copy} title={labels.copy}>
        {copied ? <Check size={16} /> : <Link2 size={16} />}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? labels.copied : ""}
      </span>
    </div>
  );
}

function WhatsAppGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.2-.2-.4-.3Z" />
    </svg>
  );
}
