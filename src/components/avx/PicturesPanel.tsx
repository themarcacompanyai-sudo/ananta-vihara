"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { CoverRow, PicturesBoard } from "@/server/console/pictures";
import { Ic } from "./Icon";
import { Field, FormFoot, Modal, useConsole } from "./kit";
import { PicturePicker } from "./PicturePicker";
import { PageHead } from "./view";

const TABS = [["article", "Articles"], ["home", "Homepage"], ["temple", "Temples"], ["festival", "Festivals"]] as const;
type Tab = (typeof TABS)[number][0];
type Slot = PicturesBoard["slots"][number];

export function PicturesPanel({ b, storage, start }: { b: PicturesBoard; storage: boolean; start: Tab }) {
  const { run, busy } = useConsole();
  const [tab, setTab] = useState<Tab>(start);
  const [find, setFind] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [cover, setCover] = useState<CoverRow | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const term = find.trim().toLowerCase();
  const rows = b.covers.filter((c) => c.kind === tab && c.name.toLowerCase().includes(term) && (!onlyMissing || !c.url));
  const missing = b.covers.filter((c) => c.kind === tab && !c.url).length;
  const slots = b.slots.filter((s) => `${s.group} ${s.label}`.toLowerCase().includes(term));
  const patch = (p: Partial<CoverRow>) => setCover((c) => c && { ...c, ...p });

  const saveCover = async () => {
    if (!cover) return;
    const { kind, id, url, alt, altTa, credit, creditUrl } = cover;
    if ((await run("pictures.cover", { kind, id, url, alt, altTa, credit, creditUrl }, url ? "Picture changed" : "Picture removed")) !== null) setCover(null);
  };
  const saveSlot = async () => {
    if (slot && (await run("pictures.slot", { slot: slot.slot, url: slot.url }, "Homepage picture changed")) !== null) setSlot(null);
  };

  return (
    <div className="avx avx-page">
      <PageHead eyebrow="Growth" title="Website" em="pictures" text={<>Change any picture on the website. The change is live as soon as you save. Room photos are under <Link href="/admin/accommodation"><b>Rooms &amp; pricing</b></Link>.</>} />
      <div className="toolbar">
        <div className="seg" role="group" aria-label="Which pictures">{TABS.map(([k, label]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>)}</div>
        <div className="toolbar__btns">
          {tab !== "home" && missing > 0 && <button className="chip" type="button" aria-pressed={onlyMissing} onClick={() => setOnlyMissing(!onlyMissing)}>No picture yet ({missing})</button>}
          <div className="field" style={{ minWidth: "min(16rem,100%)" }}><input type="search" aria-label="Find a picture" placeholder="Find…" value={find} onChange={(e) => setFind(e.target.value)} /></div>
        </div>
      </div>

      <ul className="pics">
        {tab === "home"
          ? slots.map((s) => (
              <li key={s.slot}>
                <button className="pic" type="button" onClick={() => setSlot({ ...s, url: s.url ?? s.built })}>
                  <span className="pic__img"><Image src={s.url ?? s.built} alt="" width={420} height={300} sizes="(min-width: 990px) 18rem, 46vw" /></span>
                  <b>{s.label}</b>
                  <small>{s.group}{s.url ? " · changed" : ""}</small>
                  <span className="pic__edit"><Ic n="edit" />Change</span>
                </button>
              </li>
            ))
          : rows.map((c) => (
              <li key={c.id}>
                <button className="pic" type="button" onClick={() => setCover(c)}>
                  <span className="pic__img">{c.url ?? c.built ? <Image src={(c.url ?? c.built)!} alt="" width={420} height={300} sizes="(min-width: 990px) 18rem, 46vw" /> : <span className="empty">No picture yet</span>}</span>
                  <b>{c.name}</b>
                  <small>{c.status === "published" ? "Published" : "Not published"}{c.kind === "temple" && !c.url && c.built ? " · built-in photo" : ""}</small>
                  <span className="pic__edit"><Ic n="edit" />{c.url ? "Change" : "Add picture"}</span>
                </button>
              </li>
            ))}
      </ul>
      {(tab === "home" ? slots : rows).length === 0 && <p className="empty">Nothing here matches.</p>}

      <Modal open={Boolean(cover)} onClose={() => setCover(null)} eyebrow={TABS.find(([k]) => k === cover?.kind)?.[1]} title={cover?.name ?? ""}>
        {cover && (
          <form className="form" onSubmit={(e) => { e.preventDefault(); void saveCover(); }}>
            <PicturePicker value={cover.url} storage={storage} library={b.library} onPick={(p) => patch({ url: p.url, alt: b.library.find((m) => m.url === p.url)?.alt ?? "", altTa: "", credit: "", creditUrl: "" })} />
            {cover.url && (
              <>
                <Field label="What the picture shows" hint="Read aloud to people who can't see it, and used by Google."><input value={cover.alt} required minLength={3} maxLength={200} onChange={(e) => patch({ alt: e.target.value })} /></Field>
                {cover.kind === "article" && <Field label="The same in Tamil (optional)"><input lang="ta" value={cover.altTa} maxLength={300} onChange={(e) => patch({ altTa: e.target.value })} /></Field>}
                <Field label="Photographer or source (optional)" hint="Shown under the picture. Needed when the photo isn't your own. Pictures found on Google usually belong to someone; use only those you have permission for."><input value={cover.credit} maxLength={160} placeholder="Photo: name, licence" onChange={(e) => patch({ credit: e.target.value })} /></Field>
                <Field label="Link to the source (optional)"><input type="url" value={cover.creditUrl} placeholder="https://" onChange={(e) => patch({ creditUrl: e.target.value })} /></Field>
                <p><button className="linkbtn" type="button" onClick={() => patch({ url: null })}>Remove this picture</button></p>
              </>
            )}
            <FormFoot onCancel={() => setCover(null)} submit="Save" busy={busy === "pictures.cover"} icon="check" />
          </form>
        )}
      </Modal>

      <Modal open={Boolean(slot)} onClose={() => setSlot(null)} eyebrow={slot?.group} title={slot?.label ?? ""}>
        {slot && (
          <form className="form" onSubmit={(e) => { e.preventDefault(); void saveSlot(); }}>
            <PicturePicker value={slot.url} storage={storage} library={b.library} onPick={(p) => setSlot({ ...slot, url: p.url })} />
            {slot.url !== slot.built && <p><button className="linkbtn" type="button" onClick={() => setSlot({ ...slot, url: slot.built })}>Go back to the original picture</button></p>}
            <p className="hint">The words beside this picture are under <Link href="/admin/website"><b>Website content</b></Link>.</p>
            <FormFoot onCancel={() => setSlot(null)} submit="Save" busy={busy === "pictures.slot"} icon="check" />
          </form>
        )}
      </Modal>
    </div>
  );
}
