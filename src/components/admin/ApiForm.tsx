"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Collects named fields into JSON and sends them to an admin API.
 * Name suffixes set the type: `price:number`, `published:bool`, `amenities:list`
 * (comma or newline separated), `timings:json`. Nested keys use dots: `guest.fullName`.
 */
export function formToJson(form: HTMLFormElement): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const set = (path: string, v: unknown) => {
    const keys = path.split(".");
    let o = out as Record<string, unknown>;
    keys.slice(0, -1).forEach((k) => (o = (o[k] ??= {}) as Record<string, unknown>));
    o[keys[keys.length - 1]] = v;
  };
  const els = Array.from(form.elements) as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[];
  const multi = new Map<string, string[]>();
  for (const el of els) {
    if (!el.name || el.disabled) continue;
    const [name, type] = el.name.split(":");
    if (type === "bool") {
      set(name, (el as HTMLInputElement).checked);
      continue;
    }
    if (type === "multi") {
      if ((el as HTMLInputElement).checked) multi.set(name, [...(multi.get(name) ?? []), el.value]);
      else if (!multi.has(name)) multi.set(name, []);
      continue;
    }
    if (el instanceof HTMLInputElement && el.type === "radio" && !el.checked) continue;
    const raw = el.value;
    if (type === "number") set(name, raw === "" ? null : Number(raw));
    else if (type === "list") set(name, raw.split(/[\n,]/).map((s) => s.trim()).filter(Boolean));
    else if (type === "lines") set(name, raw.split("\n").map((s) => s.trim()).filter(Boolean));
    else if (type === "json") {
      try {
        set(name, raw.trim() ? JSON.parse(raw) : null);
      } catch {
        throw new Error(`“${name}” is not valid JSON`);
      }
    } else if (type === "nullable") set(name, raw === "" ? null : raw);
    else set(name, raw);
  }
  multi.forEach((v, k) => set(k, v));
  return out;
}

export async function apiCall<T = unknown>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: body === undefined ? undefined : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = json?.error?.details;
    const detail = Array.isArray(d) && d[0]?.path ? ` (${d[0].path})` : "";
    throw Object.assign(new Error((json?.error?.message ?? `Request failed (${res.status})`) + detail), { details: d, status: res.status });
  }
  return json.data as T;
}

const noopSubscribe = () => () => {};

export function ApiForm({
  action,
  method = "POST",
  children,
  submitLabel = "Save",
  redirectTo,
  redirectField,
  confirm,
  className,
  resetOnSuccess,
  danger,
  inline,
  extra,
}: {
  action: string;
  method?: "POST" | "PATCH" | "PUT" | "DELETE";
  children?: ReactNode;
  submitLabel?: string;
  /** Static redirect after success, or one built from a field of the response (`{id}` placeholder). */
  redirectTo?: string;
  redirectField?: string;
  confirm?: string;
  className?: string;
  resetOnSuccess?: boolean;
  danger?: boolean;
  inline?: boolean;
  extra?: Record<string, unknown>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // Until React has hydrated, a submit would fall back to a native GET and put the
  // field values in the URL; keep the button (and so implicit Enter-submission) off until then.
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return (
    <form
      className={cn(inline ? "inline-flex flex-wrap items-end gap-3" : "space-y-5", className)}
      onSubmit={async (e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const form = e.currentTarget;
        setBusy(true);
        setMsg(null);
        try {
          const data = await apiCall<Record<string, unknown>>(action, method, { ...formToJson(form), ...extra });
          if (resetOnSuccess) form.reset();
          if (redirectTo) {
            const id = redirectField && data ? String(data[redirectField] ?? "") : "";
            router.push(redirectTo.replace("{id}", id));
          } else setMsg({ ok: true, text: "Saved" });
          router.refresh();
        } catch (err) {
          setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      <div className={cn("flex flex-wrap items-center gap-3", inline && "pb-0.5")}>
        <button type="submit" className={cn("adm-btn", danger ? "adm-btn-danger" : "adm-btn-primary")} disabled={busy || !ready}>
          {busy && <Loader2 size={14} className="animate-spin" />} {submitLabel}
        </button>
        {msg && (
          <span role={msg.ok ? "status" : "alert"} className={cn("text-sm", msg.ok ? "text-emerald" : "text-red-700")}>
            {msg.text}
          </span>
        )}
      </div>
    </form>
  );
}

/** A single-click action (e.g. "Approve") with optional confirmation and JSON body. */
export function ActionButton({ action, method = "POST", body, label, confirm, variant = "secondary", redirectTo }: { action: string; method?: string; body?: unknown; label: string; confirm?: string; variant?: "primary" | "secondary" | "danger"; redirectTo?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={busy}
        className={cn("adm-btn", variant === "primary" ? "adm-btn-primary" : variant === "danger" ? "adm-btn-danger" : "adm-btn-secondary")}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          setBusy(true);
          setErr(null);
          try {
            await apiCall(action, method, body ?? {});
            if (redirectTo) router.push(redirectTo);
            router.refresh();
          } catch (e) {
            setErr(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy && <Loader2 size={14} className="animate-spin" />} {label}
      </button>
      {err && (
        <span role="alert" className="mt-1 max-w-xs text-xs text-red-700">
          {err}
        </span>
      )}
    </span>
  );
}
