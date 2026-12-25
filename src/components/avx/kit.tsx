"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { apiCall } from "@/components/admin/ApiForm";
import { Ic, type IconName } from "./Icon";
import { toast } from "./toast";

export { toast } from "./toast";

const noop = () => () => {};
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

interface ToastItem {
  id: number;
  message: string;
  tone: "ok" | "error";
  out?: boolean;
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    let n = 0;
    const timers: number[] = [];
    const on = (e: Event) => {
      const { message, tone } = (e as CustomEvent<{ message: string; tone: "ok" | "error" }>).detail;
      const id = ++n;
      const life = tone === "error" ? 6000 : 2800;
      setItems((l) => [...l.slice(-3), { id, message, tone }]);
      timers.push(window.setTimeout(() => setItems((l) => l.map((t) => (t.id === id ? { ...t, out: true } : t))), life));
      timers.push(window.setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), life + 300));
    };
    window.addEventListener("avx-toast", on);
    return () => {
      window.removeEventListener("avx-toast", on);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);
  return (
    <div className="avx avx-layer">
      <div className="toasts" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast${t.out ? " out" : ""}${t.tone === "error" ? " toast--error" : ""}`} role={t.tone === "error" ? "alert" : "status"}>
            <i>
              <Ic n={t.tone === "error" ? "alert" : "check"} />
            </i>
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Shared behaviour of the modal and drawer: Escape closes, focus moves in, stays in and returns. */
function useOverlay(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const box = ref.current;
    const items = () => [...(box?.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select,textarea,[tabindex='0']") ?? [])].filter((e) => e.offsetParent !== null);
    const t = window.setTimeout(() => (box?.querySelector<HTMLElement>("[data-autofocus]") ?? box?.querySelector<HTMLElement>(".x"))?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      const layers = document.querySelectorAll("[data-avx-layer]");
      if (layers[layers.length - 1] !== box) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        close.current();
      } else if (e.key === "Tab") {
        const f = items();
        if (!f.length) return;
        const [first, last] = [f[0], f[f.length - 1]];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = scroll;
      before?.focus?.();
    };
  }, [open]);
  return ref;
}

/** Applies the open class a frame after mounting, so the design's slide and pop transitions run. */
function useEntered(open: boolean) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => setOn(true));
    return () => {
      cancelAnimationFrame(id);
      setOn(false);
    };
  }, [open]);
  return on;
}

export function Modal({ open, onClose, eyebrow, title, wide, children }: { open: boolean; onClose: () => void; eyebrow?: ReactNode; title: ReactNode; wide?: boolean; children: ReactNode }) {
  const ref = useOverlay(open, onClose);
  const on = useEntered(open);
  const mounted = useMounted();
  if (!open || !mounted) return null;
  return createPortal(
    <div className="avx avx-layer">
      <div className={`scrim${on ? " is-open" : ""}`} onClick={onClose} style={{ zIndex: 92 }} />
      <div className={`modal${wide ? " modal--wide" : ""}${on ? " is-open" : ""}`} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} ref={ref} data-avx-layer>
        <div className="modal__head">
          <div>
            {eyebrow && <span className="ph__eyebrow">{eyebrow}</span>}
            <h3>{title}</h3>
          </div>
          <button className="x" type="button" onClick={onClose} aria-label="Close">
            <Ic n="x" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({ open, onClose, label, head, children, foot }: { open: boolean; onClose: () => void; label: string; head: ReactNode; children: ReactNode; foot?: ReactNode }) {
  const ref = useOverlay(open, onClose);
  const on = useEntered(open);
  const mounted = useMounted();
  if (!open || !mounted) return null;
  return createPortal(
    <div className="avx avx-layer">
      <div className={`scrim${on ? " is-open" : ""}`} onClick={onClose} />
      <div className={`drawer${on ? " is-open" : ""}`} role="dialog" aria-modal="true" aria-label={label} ref={ref} data-avx-layer>
        <div className="drawer__head">
          <div>{head}</div>
          <button className="x" type="button" onClick={onClose} aria-label="Close">
            <Ic n="x" />
          </button>
        </div>
        <div className="drawer__body">{children}</div>
        {foot && <div className="drawer__foot">{foot}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Runs a console action, shows the result and refreshes the page's data. */
export function useConsole() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async <T = unknown>(action: string, input: unknown = {}, done?: string | ((data: T) => string | undefined), opts: { key?: string; refresh?: boolean } = {}): Promise<T | null> => {
      setBusy(opts.key ?? action);
      try {
        const data = await apiCall<T>(`/api/v1/admin/console/${action}`, "POST", input);
        const text = typeof done === "function" ? done(data) : done;
        if (text) toast(text);
        if (opts.refresh !== false) router.refresh();
        return data;
      } catch (e) {
        toast(e instanceof Error ? e.message : "Something went wrong", "error");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [router],
  );
  return { run, busy, router };
}

export function Toggle({ checked, onChange, disabled, children, sr, style }: { checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; children?: ReactNode; sr?: string; style?: React.CSSProperties }) {
  return (
    <label className="toggle" style={style}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span />
      {children}
      {sr && <span className="sr">{sr}</span>}
    </label>
  );
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function FormFoot({ onCancel, submit, busy, icon }: { onCancel: () => void; submit: string; busy?: boolean; icon?: IconName }) {
  return (
    <div style={{ display: "flex", justifyContent: "flex-end", gap: ".5rem" }}>
      <button className="btn btn--ghost" type="button" onClick={onCancel}>
        Cancel
      </button>
      <button className="btn btn--saffron" type="submit" disabled={busy}>
        {icon && <Ic n={icon} />}
        {busy ? "Saving…" : submit}
      </button>
    </div>
  );
}

export async function copyText(text: string, done = "Link copied") {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast("Your browser blocked copying. Select the text and copy it yourself.", "error");
  }
}
