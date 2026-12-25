import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, localePath } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { siteContext } from "@/server/site";
import { integrations } from "@/server/env";
import { q1 } from "@/server/db";
import { AppError } from "@/server/errors";
import { payView, type PayView } from "@/server/services/guest-pay";
import { balanceOf } from "@/server/services/guest-messages";
import { whatsappLink } from "@/lib/domain/desk";
import { fill } from "@/components/av/copy";
import { Icon } from "@/components/av/Icons";
import { PayForm } from "@/components/pay/PayForm";
import { payCopy } from "@/components/pay/copy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your booking", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function PayPage({ params, searchParams }: { params: Promise<{ lang: string; reference: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { lang, reference } = await params;
  if (!isLocale(lang)) notFound();
  const { k } = await searchParams;
  const token = typeof k === "string" ? k : "";
  let view: PayView;
  try {
    view = await payView(decodeURIComponent(reference), token);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  const { booking: b, state, amount, hasId } = view;
  const { settings } = await siteContext(lang);
  const c = payCopy[lang];
  const extra = await q1<{ city: string | null; photo: string | null }>(
    `select g.city, (select url from room_images i where i.room_id = b.room_id order by i.is_cover desc, i.sort_order limit 1) as photo from bookings b join guests g on g.id = b.guest_id where b.id = $1`,
    [b.id],
  );
  const inr = (n: number) => formatINR(n, lang);
  const people = b.adults + b.children;
  const paid = b.amount_paid_paise - b.amount_refunded_paise;
  const payable = state === "advance" || state === "balance";
  const message = { confirmed: [c.confirmedTitle, ""], expired: [c.expiredTitle, c.expiredBody], closed: [c.closedTitle, c.closedBody], advance: null, balance: null }[state];
  const phone = settings.contact.phones[0];
  const wa = whatsappLink(settings.contact.whatsapp ?? phone, b.reference);
  return (
    <section className="pay">
      <div className="pay__card">
        <div className="pay__stay">
          {/* eslint-disable-next-line @next/next/no-img-element -- small thumbnail that may come from storage */}
          {extra?.photo && <img src={extra.photo} alt="" width={96} height={96} />}
          <div>
            <span className="pay__eyebrow">{c.eyebrow[state]} · {b.reference}</span>
            <h1>{lang === "ta" && b.room_name_ta ? b.room_name_ta : b.room_name_en}</h1>
            <p>{formatDate(b.check_in, lang)} → {formatDate(b.check_out, lang)} · {b.nights === 1 ? c.night : fill(c.nights, { n: String(b.nights) })} · {people === 1 ? c.guest : fill(c.guests, { n: String(people) })}</p>
            {state === "advance" && b.hold_expires_at && <p className="pay__hold">{fill(c.until, { time: formatDateTime(b.hold_expires_at, lang) })}</p>}
          </div>
        </div>
        {(payable || state === "confirmed") && (
          <dl className="pay__sum">
            <div><dt>{b.tax_paise > 0 ? c.totalTax : c.total}</dt><dd>{inr(b.total_paise)}</dd></div>
            {paid > 0 && <div><dt>{c.paid}</dt><dd>{inr(paid)}</dd></div>}
            {payable && <div className="is-total"><dt>{state === "advance" ? c.now : c.nowBalance}</dt><dd>{inr(amount)}</dd></div>}
            {(state !== "balance" || balanceOf(b) > amount) && <div><dt>{c.later}</dt><dd>{inr(Math.max(0, balanceOf(b) - (payable ? amount : 0)))}</dd></div>}
          </dl>
        )}
        {payable && (state === "advance" || integrations.razorpay()) ? (
          <PayForm
            c={c} reference={b.reference} token={token} amount={inr(amount)} mode={state} online={integrations.razorpay()} askId={integrations.storage()} hasId={hasId} idDays={settings.desk.id_delete_days} locale={lang}
            start={{ name: b.guest_name.startsWith("Guest (") ? "" : b.guest_name, phone: b.guest_phone ?? "", email: b.guest_email ?? "", city: extra?.city ?? "", purpose: b.purpose }}
          />
        ) : message ? (
          <div className="pay__done">
            {state === "confirmed" && <span className="bk__tick"><Icon id="i-check" /></span>}
            <h2>{message[0]}</h2>
            {message[1] && <p>{message[1]}</p>}
            {state === "confirmed" && <a className="btn btn--line" href={`${localePath(lang, `/booking/${b.reference}`)}?token=${encodeURIComponent(token)}`}>{c.manage}</a>}
          </div>
        ) : null}
        <div className="pay__help">
          {phone && <a className="btn btn--line btn--sm" href={`tel:${phone.replace(/\s/g, "")}`}>{c.call}</a>}
          {wa && <a className="btn btn--line btn--sm" href={wa} target="_blank" rel="noopener noreferrer"><Icon id="i-wa" />{c.wa}</a>}
        </div>
      </div>
    </section>
  );
}
