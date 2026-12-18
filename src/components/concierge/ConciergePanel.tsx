"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, ExternalLink, Sparkles, X } from "lucide-react";
import type { Dictionary, Locale } from "@/lib/i18n";

interface Msg {
  role: "user" | "assistant";
  content: string;
  sources?: { title: string; url: string }[];
  actions?: { label: string; href: string }[];
  error?: boolean;
}

/** Renders plain text with paragraphs and "- " bullets. No HTML is ever injected. */
function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <>
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) {
          return (
            <ul key={i} className="my-2 space-y-1">
              {lines.map((l, j) => <li key={j} className="relative pl-4 before:absolute before:top-[0.7em] before:left-0 before:h-px before:w-2 before:bg-gold">{l.replace(/^\s*[-•*]\s+/, "").replace(/\*\*/g, "")}</li>)}
            </ul>
          );
        }
        return <p key={i} className="my-2 whitespace-pre-line">{b.replace(/\*\*/g, "")}</p>;
      })}
    </>
  );
}

export function ConciergePanel({ open, onClose, locale, dict }: { open: boolean; onClose: () => void; locale: Locale; dict: Dictionary["concierge"] }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) setTimeout(() => field.current?.focus(), 250);
  }, [open]);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next: Msg[] = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      const history = next.filter((m) => !m.error).slice(-12).map(({ role, content }) => ({ role, content }));
      const res = await fetch("/api/v1/ai/concierge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locale, messages: history }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? dict.unavailable);
      setMessages((m) => [...m, { role: "assistant", content: json.data.reply, sources: json.data.sources, actions: json.data.actions }]);
    } catch (e) {
      setMessages((m) => [...m, { role: "assistant", content: (e as Error).message || dict.unavailable, error: true }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          role="dialog"
          aria-label={`${dict.name} — ${dict.subtitle}`}
          initial={{ opacity: 0, y: 30, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.98 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-3 bottom-3 z-[70] flex h-[min(680px,calc(100svh-1.5rem))] flex-col overflow-hidden bg-ivory shadow-lift ring-1 ring-gold/30 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[420px]"
        >
          <header className="flex items-center gap-3 bg-forest-deep px-5 py-4 text-ivory">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-gold text-forest-deep"><Sparkles size={18} /></span>
            <div className="flex-1">
              <p className="font-display text-xl leading-none">{dict.name}</p>
              <p className="mt-1 text-xs text-ivory/60">{dict.subtitle}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 text-ivory/70 hover:text-ivory"><X size={20} /></button>
          </header>

          <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto px-5 py-5 text-[0.93rem] leading-relaxed" aria-live="polite">
            {messages.length === 0 && (
              <div className="space-y-2">
                {dict.suggestions.map((s) => (
                  <button key={s} type="button" onClick={() => send(s)} className="block w-full border border-mist bg-white px-4 py-3 text-left text-sm text-forest transition-colors hover:border-gold">
                    {s}
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "ml-10 bg-forest px-4 py-3 text-ivory" : `mr-4 ${m.error ? "text-[#8a3b2a]" : "text-charcoal"}`}>
                {m.role === "assistant" ? <RichText text={m.content} /> : m.content}
                {m.actions && m.actions.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {m.actions.map((a) => <Link key={a.href} href={a.href} onClick={onClose} className="btn btn-gold !min-h-9 !px-4 !text-[0.68rem]">{a.label}</Link>)}
                  </div>
                )}
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-3 border-t border-mist pt-2">
                    <p className="text-[0.65rem] font-semibold tracking-[0.2em] text-stone uppercase">{dict.sources}</p>
                    <ul className="mt-1 space-y-0.5">
                      {m.sources.map((s) => (
                        <li key={s.url}><a href={s.url} className="inline-flex items-center gap-1 text-xs text-emerald underline-offset-2 hover:underline" target={s.url.startsWith("http") && !s.url.includes(location.host) ? "_blank" : undefined} rel="noopener noreferrer">{s.title}<ExternalLink size={10} /></a></li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
            {busy && (
              <div className="flex gap-1.5 py-2" aria-label="Thinking">
                {[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold" style={{ animationDelay: `${d * 150}ms` }} />)}
              </div>
            )}
          </div>

          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="border-t border-mist bg-white p-3">
            <div className="flex items-end gap-2">
              <textarea
                ref={field}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
                placeholder={dict.placeholder}
                rows={1}
                maxLength={2000}
                className="max-h-32 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-sm outline-none"
                aria-label={dict.placeholder}
              />
              <button type="submit" disabled={busy || !input.trim()} aria-label={dict.send} className="grid h-11 w-11 shrink-0 place-items-center bg-forest text-ivory disabled:opacity-40"><ArrowUp size={18} /></button>
            </div>
            <p className="px-2 pt-2 text-[0.68rem] leading-snug text-stone">{dict.disclaimer}</p>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
