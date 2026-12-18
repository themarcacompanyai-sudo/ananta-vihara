"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";

/** Multipart upload to /api/v1/admin/media (type and size are re-checked on the server). */
export function MediaUpload({ tags }: { tags: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        setBusy(true);
        setMsg(null);
        try {
          const res = await fetch("/api/v1/admin/media", { method: "POST", body: new FormData(form) });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(json?.error?.message ?? `Upload failed (${res.status})`);
          form.reset();
          setMsg({ ok: true, text: "Uploaded" });
          router.refresh();
        } catch (err) {
          setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
        } finally {
          setBusy(false);
        }
      }}
    >
      <input type="file" name="file" accept="image/jpeg,image/png,image/webp" required className="block w-full text-sm" />
      <label className="block"><span className="adm-label">Alt text (English)</span><input name="alt_en" required minLength={3} className="adm-input" /></label>
      <label className="block"><span className="adm-label">Alt text (Tamil)</span><input name="alt_ta" className="adm-input" lang="ta" /></label>
      <label className="block"><span className="adm-label">Credit</span><input name="credit" className="adm-input" /></label>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {tags.map((t) => <label key={t} className="flex items-center gap-1 text-xs"><input type="checkbox" name="tags" value={t} className="accent-emerald" />{t}</label>)}
      </div>
      <p className="text-xs text-stone">JPEG, PNG or WebP, up to 8 MB.</p>
      <div className="flex items-center gap-3">
        <button className="adm-btn adm-btn-primary" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" />} Upload</button>
        {msg && <span role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-emerald" : "text-red-700"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

export function CopyUrl({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="w-full truncate text-left font-mono text-[11px] text-stone hover:text-forest" title="Copy URL" onClick={() => navigator.clipboard.writeText(url).then(() => setDone(true))}>
      {done ? "Copied ✓" : url}
    </button>
  );
}
