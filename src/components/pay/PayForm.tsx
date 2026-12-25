"use client";

import { useState, type FormEvent } from "react";
import { PURPOSES } from "@/lib/domain/desk";
import { shrinkImage } from "@/lib/shrink-image";
import { startCheckout } from "@/components/booking/checkout";
import { Icon } from "@/components/av/Icons";
import { fill } from "@/components/av/copy";
import type { PayCopy } from "./copy";

const ID_TYPES = ["Aadhaar", "Driving licence", "Passport", "Voter ID"];
type Done = "paid" | "saved" | null;

export function PayForm({ c, reference, token, amount, mode, online, askId, hasId, idDays, start, locale }: {
  c: PayCopy; reference: string; token: string; amount: string; mode: "advance" | "balance"; online: boolean; askId: boolean; hasId: boolean; idDays: number;
  start: { name: string; phone: string; email: string; city: string; purpose: string }; locale: "en" | "ta";
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (mode === "advance") {
        const f = form.get("file");
        if (f instanceof File && f.size) {
          const small = await shrinkImage(f);
          if (small.size > 4_000_000) throw new Error(c.big);
          form.set("file", small);
        } else form.delete("file");
        form.set("k", token);
        const res = await fetch(`/api/v1/pay/${encodeURIComponent(reference)}`, { method: "POST", body: form });
        const json = await res.json().catch(() => null);
        if (!res.ok) throw new Error(json?.error?.message ?? c.notPaid);
        if (!online) return setDone("saved");
      }
      const r = await startCheckout({ reference, token, description: reference, locale });
      if (r === "paid") setDone("paid");
      else setError(c.notPaid);
    } catch (err) {
      setError(err instanceof Error ? err.message : c.notPaid);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    const [title, body] = done === "saved" ? [c.savedTitle, c.savedBody] : [mode === "balance" ? c.doneBalance : c.doneTitle, c.doneBody];
    return (
      <div className="pay__done" role="status">
        <span className="bk__tick"><Icon id="i-check" /></span>
        <h2>{title}</h2>
        <p>{fill(body, { amount })}</p>
        {done === "paid" && <a className="btn btn--line" href={`${locale === "ta" ? "/ta" : ""}/booking/${encodeURIComponent(reference)}?token=${encodeURIComponent(token)}`}>{c.manage}</a>}
      </div>
    );
  }

  const purposes = [...new Set([...PURPOSES, ...(start.purpose ? [start.purpose] : [])])];
  return (
    <form className="pay__form" onSubmit={submit}>
      {mode === "advance" && (
        <>
          <div className="form__row">
            <label className="field"><span>{c.name}</span><input name="name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={start.name} /></label>
            <label className="field"><span>{c.mobile}</span><input name="phone" required type="tel" inputMode="tel" maxLength={24} autoComplete="tel" defaultValue={start.phone} /></label>
          </div>
          <div className="form__row">
            <label className="field"><span>{c.email}</span><input name="email" type="email" maxLength={200} autoComplete="email" defaultValue={start.email} /></label>
            <label className="field"><span>{c.city}</span><input name="city" maxLength={80} autoComplete="address-level2" defaultValue={start.city} /></label>
          </div>
          <label className="field"><span>{c.purpose}</span><select name="purpose" defaultValue={start.purpose || purposes[0]}>{purposes.map((p) => <option key={p}>{p}</option>)}</select></label>
          {askId && (
            <div className="form__row">
              <label className="field"><span>{c.idType}</span><select name="idType">{ID_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
              <label className="field"><span>{c.id}</span><input name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required={!hasId} /></label>
            </div>
          )}
          {askId && hasId && <p className="form__note">{c.idHave}</p>}
          {askId ? <label className="pay__consent"><input type="checkbox" name="consent" value="yes" required /><span>{fill(c.consent, { days: String(idDays) })}</span></label> : <input type="hidden" name="consent" value="yes" />}
          {!online && <p className="form__note">{c.offline}</p>}
        </>
      )}
      {error && <p className="pay__error" role="alert">{error}</p>}
      <button className="btn btn--saffron pay__go" type="submit" disabled={busy}>{busy ? c.busy : online ? fill(c.pay, { amount }) : c.save}</button>
      {online && <p className="form__note" style={{ textAlign: "center" }}>{c.fine}</p>}
    </form>
  );
}
