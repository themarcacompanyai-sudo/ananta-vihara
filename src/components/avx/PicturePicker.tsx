"use client";

import Image from "next/image";
import { useState } from "react";
import { shrinkImage } from "@/lib/shrink-image";
import { Ic } from "./Icon";
import { toast } from "./kit";

export interface Picked { url: string; width: number; height: number }
export interface LibraryPicture { url: string; alt: string }

const LIMIT = 4_000_000; // the server accepts requests up to about 4.5 MB
const FIRST = 24;

/** Keeps large photos at up to 4K, and goes smaller only when the file would still be too big to send. */
async function prepare(file: File): Promise<File> {
  let f = file;
  for (const side of [3840, 2560, 1920]) if (f.size > LIMIT) f = await shrinkImage(f, side, LIMIT);
  return f;
}

const measure = (src: string) =>
  new Promise<{ width: number; height: number }>((done, fail) => {
    const img = new window.Image();
    img.onload = () => done({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => fail(new Error("That picture could not be opened"));
    img.src = src;
  });

/** Upload a picture from this device, or choose one that is already in the library. */
export function PicturePicker({ value, onPick, library, storage }: { value: string | null; onPick: (p: Picked) => void; library: LibraryPicture[]; storage: boolean }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const ready = await prepare(file);
      if (ready.size > LIMIT) throw new Error("That file is too large. Choose a JPEG, PNG or WebP picture.");
      const local = URL.createObjectURL(ready);
      const size = await measure(local).finally(() => URL.revokeObjectURL(local));
      const form = new FormData();
      form.set("file", ready);
      const res = await fetch("/api/v1/admin/pictures", { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as { data?: { url: string }; url?: string; error?: { message?: string } } | null;
      const url = body?.data?.url ?? body?.url;
      if (!res.ok || !url) throw new Error(body?.error?.message ?? "Could not upload that picture");
      onPick({ url, ...size });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not upload that picture", "error");
    } finally {
      setBusy(false);
    }
  };
  const choose = async (url: string) => {
    try {
      onPick({ url, ...(await measure(url)) });
      setOpen(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : "That picture could not be opened", "error");
    }
  };

  return (
    <div className="picker">
      <div className="picker__now">{value ? <Image src={value} alt="" width={720} height={480} sizes="(min-width: 640px) 34rem, 92vw" /> : <span className="empty">No picture yet</span>}</div>
      <div className="picker__btns">
        <label className={`btn btn--sm${storage && !busy ? "" : " is-disabled"}`}>
          <Ic n="upload" />
          {busy ? "Uploading…" : value ? "Upload another" : "Upload a picture"}
          <input className="sr" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || !storage} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <button className="btn btn--ghost btn--sm" type="button" aria-expanded={open} onClick={() => setOpen(!open)}><Ic n="grid" />Choose from library</button>
      </div>
      {!storage && <p className="hint">Uploading needs Supabase Storage, which isn&apos;t connected here. You can still choose from the library.</p>}
      {open && (
        <>
          <ul className="picker__lib">
            {(all ? library : library.slice(0, FIRST)).map((m) => (
              <li key={m.url}><button type="button" aria-pressed={m.url === value} aria-label={`Use “${m.alt}”`} onClick={() => void choose(m.url)}><Image src={m.url} alt="" width={200} height={150} sizes="140px" /></button></li>
            ))}
          </ul>
          {library.length > FIRST && !all && <button className="linkbtn" type="button" onClick={() => setAll(true)}>Show all {library.length} pictures</button>}
        </>
      )}
    </div>
  );
}
