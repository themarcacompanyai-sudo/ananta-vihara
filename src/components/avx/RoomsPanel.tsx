"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { RoomCard } from "@/server/console/operations";
import { gstPercent } from "@/lib/domain/desk";
import { shrinkImage } from "@/lib/shrink-image";
import { Ic } from "./Icon";
import { Field, FormFoot, Modal, Toggle, toast, useConsole } from "./kit";
import { CardHead, PageHead } from "./view";
import { fd, fdy, inr, plural } from "./format";

type Fields = Pick<RoomCard, "name" | "label" | "rate" | "weekend" | "max" | "minNights" | "beds" | "desc" | "amenities" | "live">;
const TINTS = ["--saffron-s", "--mist", "--lotus", "--sandal", "--green-s", "--blue-s"];
const altFrom = (f: File) => f.name.replace(/\.\w+$/, "").replace(/[-_]+/g, " ");

async function send(room: string, file: File, alt: string, replace?: string) {
  const form = new FormData();
  form.set("file", await shrinkImage(file));
  form.set("alt", alt);
  if (replace) form.set("replace", replace);
  const res = await fetch(`/api/v1/admin/rooms/${room}/photos`, { method: "POST", body: form });
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message ?? "Could not upload that photo");
}

export function RoomsPanel({ rooms, amenities, storage, site }: { rooms: RoomCard[]; amenities: { key: string; label: string }[]; storage: boolean; site: string }) {
  const { run, busy, router } = useConsole();
  const [edits, setEdits] = useState<Record<string, Partial<Fields>>>({});
  const [photo, setPhoto] = useState<{ room: string; id: string } | null>(null);
  const [adding, setAdding] = useState<{ from: RoomCard | null } | null>(null);
  const [season, setSeason] = useState<RoomCard | null>(null);
  const [drag, setDrag] = useState<{ room: string; id: string; over?: string } | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const live = rooms.filter((r) => !r.archived);
  const archived = rooms.filter((r) => r.archived);
  const dirty = Object.keys(edits).length;
  const set = (id: string, patch: Partial<Fields>) => setEdits((e) => ({ ...e, [id]: { ...e[id], ...patch } }));

  const save = async () => {
    if (!dirty) return toast("Room changes saved");
    const list = live.filter((r) => edits[r.id]).map((r) => {
      const v = { ...r, ...edits[r.id] };
      return { id: v.id, name: v.name.trim() || r.name, label: v.label, rate: v.rate, weekend: v.weekend || v.rate, max: v.max, minNights: v.minNights, beds: v.beds, desc: v.desc, amenities: v.amenities, live: v.live };
    });
    if (await run("rooms.save", { rooms: list }, "Room changes saved")) setEdits({});
  };
  const reorder = (r: RoomCard, id: string, to: number, text: string) => {
    const ids = r.photos.map((p) => p.id);
    ids.splice(to, 0, ids.splice(ids.indexOf(id), 1)[0]);
    return run("rooms.photos", { id: r.id, order: ids }, text);
  };
  const addPhotos = async (r: RoomCard, files: File[]) => {
    if (!files.length) return;
    setUploading(r.id);
    let ok = 0;
    let problem = "";
    for (const f of files) {
      try {
        await send(r.id, f, altFrom(f));
        ok++;
      } catch (e) {
        problem = e instanceof Error ? e.message : "";
      }
    }
    setUploading(null);
    if (ok) toast(`${plural(ok, "photo")} added${ok < files.length ? ` · ${files.length - ok} could not be read` : ""}`);
    else toast(problem || "Could not upload", "error");
    router.refresh();
  };

  const open = photo && live.find((r) => r.id === photo.room);
  const k = open ? open.photos.findIndex((p) => p.id === photo.id) : -1;
  const shown = open && k >= 0 ? open.photos[k] : null;
  const num = (v: string) => (v === "" ? 0 : Number(v));

  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Operations" title="Rooms &" em="pricing" text="Edit names, prices and photos. The website updates from here as soon as you save."
        actions={
          <>
            <button className="btn btn--ghost btn--sm" type="button" onClick={() => setAdding({ from: null })}><Ic n="plus" />Add new room</button>
            <button className="btn btn--saffron btn--sm" type="button" disabled={busy !== null} onClick={() => void save()}><Ic n="check" />{busy === "rooms.save" ? "Saving…" : dirty ? `Save all changes (${dirty})` : "Save all changes"}</button>
          </>
        }
      />
      <div className="rooms">
        {live.map((r, i) => {
          const v: Fields = { ...r, ...edits[r.id] };
          const cover = r.photos[0];
          return (
            <section className="card room-card" key={r.id} style={{ ["--i" as string]: i }} aria-label={r.name}>
              <div className="room-card__hero" style={{ ["--c" as string]: `rgb(var(${TINTS[i % TINTS.length]}))` }}>
                {cover ? <Image src={cover.url} alt={cover.alt} fill sizes="(max-width:900px) 100vw, 560px" /> : <span className="room-card__blob" />}
                <span className={`pill ${v.live ? "pill--green" : "pill--red"}`}>{v.live ? "Bookable" : "Hidden from website"}</span>
                <div className="room-card__names">
                  <label className="room-title"><Ic n="edit" /><input value={v.name} aria-label="Room name" onChange={(e) => set(r.id, { name: e.target.value })} /></label>
                  <input className="room-sub" value={v.label} maxLength={60} placeholder="Short label, e.g. For couples" aria-label="Short label" onChange={(e) => set(r.id, { label: e.target.value })} />
                </div>
              </div>
              <div>
                <h4 className="mini-h">Photos <small>{r.photos.length} · drag to reorder · first = cover on website</small></h4>
                <div className="photos">
                  {r.photos.map((p, n) => (
                    <button
                      key={p.id} type="button" draggable aria-label={`Photo ${n + 1}: ${p.alt}`} onClick={() => setPhoto({ room: r.id, id: p.id })}
                      className={`photo${n === 0 ? " is-cover" : ""}${drag?.id === p.id ? " dragging" : ""}${drag?.over === p.id && drag.id !== p.id ? " dragover" : ""}`}
                      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); setDrag({ room: r.id, id: p.id }); }}
                      onDragEnd={() => setDrag(null)}
                      onDragOver={(e) => { if (drag?.room !== r.id) return; e.preventDefault(); if (drag.over !== p.id) setDrag({ ...drag, over: p.id }); }}
                      onDrop={(e) => { if (drag?.room !== r.id) return; e.preventDefault(); if (drag.id !== p.id) void reorder(r, drag.id, n, n === 0 ? "New cover photo set" : "Photo order updated"); setDrag(null); }}
                    >
                      <Image src={p.url} alt="" fill sizes="120px" draggable={false} />
                      {n === 0 && <span className="photo__tag">Cover</span>}
                    </button>
                  ))}
                  <label className="photo photo--add" title={storage ? "Add photos" : "Photo storage is not connected"}>
                    <Ic n="plus" /><span>{uploading === r.id ? "Uploading…" : "Add photos"}</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden disabled={uploading !== null} onChange={(e) => { void addPhotos(r, [...(e.target.files ?? [])]); e.target.value = ""; }} />
                  </label>
                </div>
              </div>
              <div className="form-2">
                <Field label="Base rate / night" hint={`GST at this rate: ${gstPercent(v.rate * 100)}%`}><input type="number" min={1} step={100} value={v.rate || ""} onChange={(e) => set(r.id, { rate: num(e.target.value) })} /></Field>
                <Field label="Weekend rate (Fri–Sat)"><input type="number" min={1} step={100} value={v.weekend || ""} onChange={(e) => set(r.id, { weekend: num(e.target.value) })} /></Field>
                <Field label="Max guests"><input type="number" min={1} max={12} value={v.max || ""} onChange={(e) => set(r.id, { max: num(e.target.value) })} /></Field>
                <Field label="Minimum nights"><input type="number" min={1} max={7} value={v.minNights || ""} onChange={(e) => set(r.id, { minNights: num(e.target.value) })} /></Field>
                <div style={{ gridColumn: "1/-1" }}><Field label="Beds"><input value={v.beds} maxLength={200} onChange={(e) => set(r.id, { beds: e.target.value })} /></Field></div>
                <div style={{ gridColumn: "1/-1" }}><Field label="Website description"><textarea value={v.desc} maxLength={5000} onChange={(e) => set(r.id, { desc: e.target.value })} /></Field></div>
              </div>
              <div>
                <h4 className="mini-h">Amenities</h4>
                <div className="chips">
                  {amenities.map((a) => {
                    const on = v.amenities.includes(a.key);
                    return <button key={a.key} className="chip chip--sm" type="button" aria-pressed={on} onClick={() => set(r.id, { amenities: on ? v.amenities.filter((x) => x !== a.key) : [...v.amenities, a.key] })}>{a.label}</button>;
                  })}
                </div>
              </div>
              <div>
                <h4 className="mini-h">Seasonal pricing</h4>
                <div className="rules">
                  {r.rules.map((s) => (
                    <div className="rule" key={s.id}>
                      <span><b>{s.name}</b> · {fd(s.from)} – {fdy(s.to)}</span>
                      <span style={{ display: "flex", gap: ".625rem", alignItems: "center" }}><b>{inr(s.rate * 100)}</b><button className="linkbtn" type="button" aria-label={`Remove ${s.name}`} disabled={busy !== null} onClick={() => void run("rooms.rate-remove", { id: s.id }, "Seasonal rate removed")}><Ic n="x" /></button></span>
                    </div>
                  ))}
                  {!r.rules.length && <div className="rule" style={{ color: "rgb(var(--muted))" }}>No seasonal rates yet</div>}
                </div>
                <button className="btn btn--ghost btn--sm" style={{ marginTop: ".625rem" }} type="button" onClick={() => setSeason(r)}><Ic n="plus" />Add season / festival rate</button>
              </div>
              <p className="webaddr"><Ic n="globe" /><span>Web address: <b>{site}/rooms/{r.slug}</b>. It stays the same when you rename the room, so Google ranking is kept.</span></p>
              <p className="webaddr"><Ic n="edit" /><span>Room size, Tamil text and extra-guest charges are in <Link className="linkbtn" href={`/admin/accommodation/${r.id}`}>all room details</Link>.</span></p>
              <div className="room-card__foot">
                <Toggle checked={v.live} onChange={(on) => set(r.id, { live: on })}>Show on website</Toggle>
                <span style={{ display: "flex", gap: ".375rem" }}>
                  <button className="btn btn--ghost btn--sm" type="button" onClick={() => setAdding({ from: r })}>Duplicate</button>
                  <button className="btn btn--danger btn--sm" type="button" disabled={busy !== null} onClick={() => window.confirm(`Archive ${r.name}? It disappears from the website; its booking history is kept.`) && void run("rooms.archive", { id: r.id }, `${r.name} archived · history kept`)}>Archive</button>
                </span>
              </div>
            </section>
          );
        })}
      </div>
      {archived.length > 0 && (
        <section className="card" style={{ marginTop: "1rem" }}>
          <CardHead title="Archived rooms" text="Hidden everywhere, booking history kept" />
          <div className="rules">
            {archived.map((r) => (
              <div className="rule" key={r.id}><span><b>{r.name}</b> · {plural(r.bookings, "past booking")}</span><button className="btn btn--ghost btn--sm" type="button" disabled={busy !== null} onClick={() => void run("rooms.restore", { id: r.id }, `${r.name} restored (hidden from website until you switch it on)`)}>Restore</button></div>
            ))}
          </div>
        </section>
      )}

      <Modal open={Boolean(shown)} onClose={() => setPhoto(null)} eyebrow={open && `${open.name} · photo ${k + 1} of ${open.photos.length}`} title={k === 0 ? "Cover photo" : "Room photo"}>
        {open && shown && (
          <>
            <Image className="photo-big" src={shown.url} alt={shown.alt} width={1000} height={700} />
            <div style={{ marginTop: ".875rem" }}>
              <Field label="Alt text (helps Google and AI search)">
                <input key={shown.id} defaultValue={shown.alt} placeholder="e.g. Villa bedroom with king bed and AC" onBlur={(e) => e.target.value.trim() !== shown.alt && void run("rooms.photo-alt", { id: open.id, photo: shown.id, alt: e.target.value }, "Alt text saved")} />
              </Field>
            </div>
            <div className="photo-acts">
              {k > 0 && <button className="btn btn--saffron btn--sm" type="button" disabled={busy !== null} onClick={() => void reorder(open, shown.id, 0, "Cover photo updated")}><Ic n="star" />Set as cover</button>}
              <button className="btn btn--ghost btn--sm" type="button" disabled={k === 0 || busy !== null} onClick={() => void reorder(open, shown.id, k - 1, "Photo order updated")}><Ic n="left" />Move left</button>
              <button className="btn btn--ghost btn--sm" type="button" disabled={k === open.photos.length - 1 || busy !== null} onClick={() => void reorder(open, shown.id, k + 1, "Photo order updated")}>Move right<Ic n="right" /></button>
              <label className="btn btn--ghost btn--sm"><Ic n="upload" />{uploading ? "Uploading…" : "Replace"}
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={uploading !== null} onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  setUploading(open.id);
                  try { await send(open.id, f, shown.alt || altFrom(f), shown.id); toast("Photo replaced"); router.refresh(); } catch (err) { toast(err instanceof Error ? err.message : "Could not read that image", "error"); }
                  setUploading(null);
                }} />
              </label>
              <button className="btn btn--danger btn--sm" type="button" disabled={busy !== null} onClick={async () => { if (window.confirm("Delete this photo?") && await run("rooms.photo-delete", { id: open.id, photo: shown.id }, "Photo deleted")) setPhoto(null); }}><Ic n="x" />Delete</button>
            </div>
          </>
        )}
      </Modal>

      <Modal open={adding !== null} onClose={() => setAdding(null)} eyebrow={adding?.from ? `Duplicate of ${adding.from.name}` : "Rooms"} title="Add new room">
        {adding && (
          <form className="form" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const t = (n: string) => String(f.get(n) ?? "").trim();
            const rate = Number(t("rate"));
            if (await run("rooms.add", { name: t("name"), label: t("label"), rate, weekend: Number(t("weekend")) || rate, max: Number(t("max")) || 2, beds: t("beds"), copyOf: adding.from?.id }, `${t("name")} added · hidden until you switch it on`)) setAdding(null);
          }}>
            <div className="form-2">
              <Field label="Room name"><input name="name" required minLength={2} data-autofocus placeholder="e.g. Deluxe Double" defaultValue={adding.from ? `${adding.from.name} (copy)` : ""} /></Field>
              <Field label="Short label"><input name="label" maxLength={60} placeholder="e.g. For families" defaultValue={adding.from?.label} /></Field>
            </div>
            <div className="form-2">
              <Field label="Base rate / night"><input name="rate" type="number" required min={1} step="any" defaultValue={adding.from?.rate ?? 3000} /></Field>
              <Field label="Weekend rate"><input name="weekend" type="number" min={1} step="any" defaultValue={adding.from?.weekend ?? 3300} /></Field>
            </div>
            <div className="form-2">
              <Field label="Max guests"><input name="max" type="number" min={1} max={12} defaultValue={adding.from?.max ?? 2} /></Field>
              <Field label="Beds"><input name="beds" defaultValue={adding.from?.beds ?? "1 queen"} /></Field>
            </div>
            <p className="info"><Ic n="info" /><span>The room starts <b>hidden from the website</b>. Add photos and a description, then switch on &quot;Show on website&quot;.</span></p>
            <FormFoot onCancel={() => setAdding(null)} submit="Add room" icon="plus" busy={busy === "rooms.add"} />
          </form>
        )}
      </Modal>

      <Modal open={season !== null} onClose={() => setSeason(null)} eyebrow={season?.name} title="Season / festival rate">
        {season && (
          <form className="form" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (await run("rooms.rate-add", { id: season.id, name: String(f.get("name")), from: String(f.get("from")), to: String(f.get("to")), rate: Number(f.get("rate")) }, "Seasonal rate added")) setSeason(null);
          }}>
            <Field label="Name"><input name="name" required minLength={2} data-autofocus placeholder="e.g. Garuda Sevai festival" /></Field>
            <div className="form-2">
              <Field label="From"><input type="date" name="from" required /></Field>
              <Field label="To" hint="Last night at this rate"><input type="date" name="to" required /></Field>
            </div>
            <Field label="Rate per night"><input type="number" name="rate" min={1} step="any" required defaultValue={season.rate + 1000} /></Field>
            <FormFoot onCancel={() => setSeason(null)} submit="Add rate" busy={busy === "rooms.rate-add"} />
          </form>
        )}
      </Modal>
    </div>
  );
}
