"use client";

import Image from "next/image";
import { useState } from "react";
import type { HomeAdsBoard } from "@/server/console/home-ads";
import type { AdState } from "@/lib/domain/home-ad";
import { HomeAdView } from "@/components/av/HomeAdView";
import { Ic } from "./Icon";
import { Field, FormFoot, Modal, Toggle, useConsole } from "./kit";
import { PicturePicker, type LibraryPicture } from "./PicturePicker";
import { PageHead, Pill } from "./view";
import { fdy } from "./format";

type Ad = Omit<HomeAdsBoard["ads"][number], "state" | "id" | "link_url" | "starts_on" | "ends_on"> & { id: string | null; link_url: string; starts_on: string; ends_on: string };
const BLANK: Ad = { id: null, image_url: "", image_width: 1, image_height: 1, image_alt: "", title_en: "", title_ta: "", text_en: "", text_ta: "", button_en: "", button_ta: "", link_url: "", sponsored: false, starts_on: "", ends_on: "", is_on: true };
const STATE: Record<AdState, [string, "green" | "blue" | "red" | ""]> = { showing: ["On the homepage now", "green"], scheduled: ["Scheduled", "blue"], ended: ["Ended", ""], off: ["Off", ""] };

const when = (a: { starts_on: string | null; ends_on: string | null }) =>
  a.starts_on && a.ends_on ? `${fdy(a.starts_on)} to ${fdy(a.ends_on)}` : a.starts_on ? `From ${fdy(a.starts_on)}` : a.ends_on ? `Until ${fdy(a.ends_on)}` : "No end date";

export function HomeAdsPanel({ b, library, storage, atOnce }: { b: HomeAdsBoard; library: LibraryPicture[]; storage: boolean; atOnce: number }) {
  const { run, busy } = useConsole();
  const [edit, setEdit] = useState<Ad | null>(null);
  const [remove, setRemove] = useState<HomeAdsBoard["ads"][number] | null>(null);
  const [tamil, setTamil] = useState(false);
  const patch = (p: Partial<Ad>) => setEdit((a) => a && { ...a, ...p });
  const showing = b.ads.filter((a) => a.state === "showing").length;
  const save = async () => {
    if (edit && (await run("homead.save", edit, edit.id ? "Ad saved" : "Ad added")) !== null) setEdit(null);
  };
  const lang = tamil ? "ta" : "en";

  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Growth" title="Homepage" em="ad"
        text={showing ? `${showing === 1 ? "One ad is" : `${showing} ads are`} on the homepage now${showing > atOnce ? `; visitors see the latest ${atOnce}` : ""}.` : "No ad is showing, so the homepage has no space for one."}
        actions={<button className="btn btn--saffron" type="button" onClick={() => setEdit(BLANK)}><Ic n="plus" />New ad</button>}
      />
      {b.ads.length ? (
        <ul className="hads">
          {b.ads.map((a) => (
            <li className="card" key={a.id}>
              <Image src={a.image_url} alt="" width={a.image_width} height={a.image_height} sizes="(min-width: 990px) 20rem, 90vw" />
              <div className="hads__text">
                <Pill s={STATE[a.state][0]} tone={STATE[a.state][1]} />
                <h3>{a.title_en || a.image_alt}</h3>
                <p className="hint">{when(a)}{a.sponsored ? " · another business" : ""}{a.link_url ? ` · opens ${a.link_url}` : ""}</p>
                <div className="hads__btns">
                  <Toggle checked={a.is_on} disabled={busy === `t${a.id}`} onChange={(on) => void run("homead.toggle", { id: a.id, on }, on ? "The ad is on" : "The ad is off the homepage", { key: `t${a.id}` })}>{a.is_on ? "On" : "Off"}</Toggle>
                  <button className="btn btn--ghost btn--sm" type="button" onClick={() => setEdit({ ...a, link_url: a.link_url ?? "", starts_on: a.starts_on ?? "", ends_on: a.ends_on ?? "" })}><Ic n="edit" />Edit</button>
                  <button className="btn btn--ghost btn--sm" type="button" onClick={() => setRemove(a)}>Delete</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <section className="card"><p className="empty">No ads yet. Add one with a picture and it appears on the homepage, under the top banner.</p></section>
      )}

      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} eyebrow="Homepage ad" title={edit?.id ? "Edit ad" : "New ad"} wide>
        {edit && (
          <form className="form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <PicturePicker value={edit.image_url || null} storage={storage} library={library} onPick={(p) => patch({ image_url: p.url, image_width: p.width, image_height: p.height })} />
            <Field label="What the picture shows" hint="Read aloud to people who can't see it. If the picture has words on it, type them here."><input value={edit.image_alt} required minLength={3} maxLength={200} onChange={(e) => patch({ image_alt: e.target.value })} /></Field>
            <p className="hint">The words below are optional. Leave them empty to show only the picture.</p>
            <div className="seg" role="group" aria-label="Language of the words"><button type="button" aria-pressed={!tamil} onClick={() => setTamil(false)}>English</button><button type="button" aria-pressed={tamil} onClick={() => setTamil(true)}>தமிழ்</button></div>
            <Field label="Heading" hint={tamil ? "Left empty, the Tamil page shows the English words." : undefined}><input lang={lang} value={edit[`title_${lang}`]} maxLength={tamil ? 120 : 90} onChange={(e) => patch({ [`title_${lang}`]: e.target.value })} /></Field>
            <Field label="Text"><textarea lang={lang} rows={3} value={edit[`text_${lang}`]} maxLength={tamil ? 400 : 300} onChange={(e) => patch({ [`text_${lang}`]: e.target.value })} /></Field>
            <div className="grid g-2">
              <Field label="Button words"><input lang={lang} value={edit[`button_${lang}`]} maxLength={tamil ? 40 : 30} placeholder={tamil ? "மேலும் அறிய" : "Learn more"} onChange={(e) => patch({ [`button_${lang}`]: e.target.value })} /></Field>
              <Field label="Where it leads" hint="A full address, or a page such as /rooms/villa"><input value={edit.link_url} maxLength={500} placeholder="https://" onChange={(e) => patch({ link_url: e.target.value })} /></Field>
              <Field label="First day (optional)"><input type="date" value={edit.starts_on} onChange={(e) => patch({ starts_on: e.target.value })} /></Field>
              <Field label="Last day (optional)" hint="It disappears by itself after this day."><input type="date" value={edit.ends_on} min={edit.starts_on || undefined} onChange={(e) => patch({ ends_on: e.target.value })} /></Field>
            </div>
            <Toggle checked={edit.sponsored} onChange={(sponsored) => patch({ sponsored })}>This advertises another business (shows the word “Advertisement”)</Toggle>
            <Toggle checked={edit.is_on} onChange={(is_on) => patch({ is_on })}>Show it on the homepage{edit.starts_on || edit.ends_on ? " on these days" : ""}</Toggle>
            {edit.image_url && (
              <div className="hads__preview" aria-label="Preview"><span className="field__label">Preview</span><div className="av-site"><HomeAdView ad={{ ...edit, id: "preview", link_url: null, button_en: edit.button_en }} locale={lang} preview /></div></div>
            )}
            <FormFoot onCancel={() => setEdit(null)} submit={edit.id ? "Save" : "Add ad"} busy={busy === "homead.save" || !edit.image_url} icon="check" />
          </form>
        )}
      </Modal>

      <Modal open={Boolean(remove)} onClose={() => setRemove(null)} eyebrow="Homepage ad" title="Delete this ad?">
        <form className="form" onSubmit={async (e) => { e.preventDefault(); if (remove && (await run("homead.delete", { id: remove.id }, "Ad deleted")) !== null) setRemove(null); }}>
          <p>“{remove?.title_en || remove?.image_alt}” will be gone for good. To hide it for a while, switch it off instead.</p>
          <FormFoot onCancel={() => setRemove(null)} submit="Delete" busy={busy === "homead.delete"} />
        </form>
      </Modal>
    </div>
  );
}
