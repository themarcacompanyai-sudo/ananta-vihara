import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, Clock, Download, MapPin, MessageCircle, Phone } from "lucide-react";
import { isLocale, localePath, t } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { siteContext } from "@/server/site";
import { getBookingByReference, getBookingDetails, guestCanCancel, tokenMatches } from "@/server/services/bookings";
import { integrations } from "@/server/env";
import { tripContacts } from "@/server/services/trip";
import { Container, PageSheet } from "@/components/site/Section";
import { CancelBooking, PayNow } from "@/components/booking/BookingActions";
import { WhatsAppRequest } from "@/components/booking/WhatsAppRequest";
import { avCopy, fill, waLink } from "@/components/av/copy";
import { stayRequestMessage, waLabel } from "@/lib/whatsapp-request";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function BookingPage({ params, searchParams }: PageProps<"/[lang]/booking/[reference]">) {
  const { lang, reference } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const row = token ? await getBookingByReference(reference) : null;
  // Same response whether the reference does not exist or the token is wrong.
  if (!row || !tokenMatches(row, token)) notFound();
  const b = (await getBookingDetails(row.id))!;
  const { dict, settings } = await siteContext(lang);
  const d = dict.booking;
  const roomName = lang === "ta" && b.room_name_ta ? b.room_name_ta : b.room_name_en;
  const now = new Date();
  const holdActive = b.status === "pending_payment" && b.hold_expires_at && new Date(b.hold_expires_at) > now;
  const due = Math.max(0, b.amount_due_now_paise - b.amount_paid_paise);
  const balance = Math.max(0, b.total_paise - b.amount_paid_paise + b.amount_refunded_paise);

  const header = {
    pending_payment: holdActive ? [d.pendingTitle, t(d.holdNotice, { min: settings.booking.hold_minutes })] : [d.expiredTitle, d.expiredBody],
    requested: [d.requestedTitle, d.requestedBody],
    confirmed: [d.confirmedTitle, d.confirmedBody],
    checked_in: [d.confirmedTitle, ""],
    checked_out: [d.confirmedTitle, ""],
    cancelled: [d.cancelledTitle, ""],
    expired: [d.expiredTitle, d.expiredBody],
    no_show: [d.cancelledTitle, ""],
  }[b.status];

  const invoiceReady = ["confirmed", "checked_in", "checked_out"].includes(b.status);
  const contact = settings.contact;
  const bk = avCopy(lang, settings.site_copy).bk;
  const whatsapp = contact.whatsapp || contact.phones[0] || "";
  const requestLink =
    b.status === "requested" && whatsapp
      ? waLink(
          whatsapp,
          stayRequestMessage(
            bk,
            {
              reference: b.reference,
              room: roomName,
              checkIn: b.check_in,
              checkOut: b.check_out,
              guests: t(d.guestsSummary, { a: b.adults, c: b.children }),
              name: b.guest_name,
              phone: b.guest_phone ?? "",
              requests: b.special_requests,
              totalPaise: b.total_paise,
            },
            lang,
          ),
        )
      : "";
  // Drivers, priests and vendors who agreed to share their number, once the stay is confirmed.
  const helpers = ["confirmed", "checked_in"].includes(b.status) ? await tripContacts() : [];

  return (
    <>
      <section className="cine-mast is-compact">
        <Container className="w-full">
          <p className="eyebrow">
            {d.reference} · <span className="font-mono tracking-[0.25em]">{b.reference}</span>
          </p>
          <h1 className="type-page cine-mast-title mt-4">{header[0]}</h1>
          {header[1] && <p className="cine-mast-intro mt-4 max-w-2xl">{header[1]}</p>}
          {holdActive && <p className="mt-3 text-sm font-semibold text-gold-deep">{t(d.holdExpires, { time: formatDateTime(b.hold_expires_at!, lang) })}</p>}
        </Container>
      </section>

      <PageSheet>
      <Container className="grid gap-12 py-16 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-8">
          <section className="rounded-lg bg-white p-8 shadow-soft">
            <p className="eyebrow">{d.stayDetails}</p>
            <h2 className="type-card mt-3">{roomName}</h2>
            <dl className="mt-6 grid gap-6 text-sm sm:grid-cols-3">
              <div>
                <dt className="field-label">{dict.search.checkIn}</dt>
                <dd className="text-base">{formatDate(b.check_in, lang, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}</dd>
                <dd className="text-stone">{settings.booking.check_in_time}</dd>
              </div>
              <div>
                <dt className="field-label">{dict.search.checkOut}</dt>
                <dd className="text-base">{formatDate(b.check_out, lang, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}</dd>
                <dd className="text-stone">{settings.booking.check_out_time}</dd>
              </div>
              <div>
                <dt className="field-label">{dict.rooms.occupancy}</dt>
                <dd className="text-base">{t(d.guestsSummary, { a: b.adults, c: b.children })}</dd>
                <dd className="text-stone">{b.nights === 1 ? d.night : t(d.nights, { n: b.nights })}</dd>
              </div>
            </dl>
            <p className="mt-6 border-t border-mist pt-4 text-sm text-stone">{b.guest_name}</p>
          </section>

          {requestLink && (
            <section className="rounded-lg border border-gold/40 bg-cream p-8">
              <h2 className="type-card">{bk.waSend}</h2>
              <p className="mt-3 mb-5 text-sm">{fill(bk.waNote, { n: waLabel(whatsapp, contact.phones) })}</p>
              <WhatsAppRequest href={requestLink} label={bk.waAgain} />
            </section>
          )}

          {holdActive && due > 0 && (
            <section className="rounded-lg border border-gold/40 bg-cream p-8">
              <h2 className="type-card">{d.completePayment}</h2>
              <div className="mt-5">
                {integrations.razorpay() ? (
                  <PayNow reference={b.reference} token={token} amountPaise={due} locale={lang} dict={d} />
                ) : (
                  <p className="text-sm">{d.payNotConfigured}</p>
                )}
              </div>
            </section>
          )}

          {["confirmed", "checked_in", "requested"].includes(b.status) && (
            <section>
              <h2 className="display-md">{d.whatNext}</h2>
              <ul className="mt-6 space-y-4 text-charcoal/85">
                <li className="flex gap-3">
                  <Clock size={18} className="mt-1 shrink-0 text-gold" />
                  {t(d.checkInInfo, { time: settings.booking.check_in_time })}
                </li>
                <li className="flex gap-3">
                  <MapPin size={18} className="mt-1 shrink-0 text-gold" />
                  <span>
                    {settings.property.address_line}, {settings.property.locality} {settings.property.postal_code}
                    {settings.property.google_maps_url && (
                      <>
                        {" · "}
                        <a href={settings.property.google_maps_url} target="_blank" rel="noopener noreferrer" className="link-underline text-forest">
                          {dict.location.directions}
                        </a>
                      </>
                    )}
                  </span>
                </li>
                <li className="flex gap-3">
                  <CalendarCheck size={18} className="mt-1 shrink-0 text-gold" />
                  <Link href={localePath(lang, "/journey-planner")} className="link-underline text-forest">
                    {dict.nav.planner}
                  </Link>
                </li>
              </ul>
            </section>
          )}

          {helpers.length > 0 && (
            <section>
              <h2 className="display-md">{lang === "ta" ? "உங்கள் பயணத்திற்கான தொடர்புகள்" : "Contacts for your trip"}</h2>
              <ul className="mt-6 divide-y divide-mist">
                {helpers.map((h) => (
                  <li key={h.phone + h.name} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span>
                      <b>{h.name}</b>
                      <span className="block text-sm text-stone">{[h.kind, h.details].filter(Boolean).join(" · ")}</span>
                    </span>
                    <a href={`tel:${h.phone.replace(/[^+\d]/g, "")}`} className="link-underline text-forest">
                      <Phone size={14} className="mr-1 inline" />
                      {h.phone}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {guestCanCancel(b, settings, now) && (
            <section className="border-t border-mist pt-8">
              <p className="mb-4 text-sm text-stone">{lang === "ta" && settings.cancellation.summary_ta ? settings.cancellation.summary_ta : settings.cancellation.summary_en}</p>
              <CancelBooking reference={b.reference} token={token} locale={lang} dict={d} />
            </section>
          )}
        </div>

        <aside className="space-y-6 lg:col-span-4">
          <div className="rounded-lg bg-forest p-7 text-ivory shadow-cinema">
            <p className="field-label !text-ivory/60">{d.priceBreakdown}</p>
            <ul className="mt-4 space-y-2 text-sm">
              <li className="flex justify-between">
                <span>{d.total}</span>
                <span className="font-display text-2xl">{formatINR(b.total_paise, lang)}</span>
              </li>
              <li className="flex justify-between text-ivory/75">
                <span>{d.paid}</span>
                <span>{formatINR(b.amount_paid_paise, lang)}</span>
              </li>
              {b.amount_refunded_paise > 0 && (
                <li className="flex justify-between text-ivory/75">
                  <span>{d.refunded}</span>
                  <span>{formatINR(b.amount_refunded_paise, lang)}</span>
                </li>
              )}
              {["requested", "confirmed", "checked_in"].includes(b.status) && balance > 0 && (
                <li className="flex justify-between text-gold-bright">
                  <span>{d.balance}</span>
                  <span>{formatINR(balance, lang)}</span>
                </li>
              )}
            </ul>
            {invoiceReady && (
              <a href={`/api/v1/bookings/${encodeURIComponent(b.reference)}/invoice?token=${encodeURIComponent(token)}`} className="btn btn-ghost-light mt-6 w-full">
                <Download size={14} /> {d.invoice}
              </a>
            )}
          </div>
          <div className="rounded-lg bg-white p-7 text-sm shadow-soft">
            <p className="field-label">{dict.common.contactUs}</p>
            <ul className="mt-3 space-y-2">
              {contact.phones.map((p) => (
                <li key={p}>
                  <a href={`tel:${p.replace(/\s/g, "")}`} className="flex items-center gap-2 hover:text-forest">
                    <Phone size={14} className="text-gold" /> {p}
                  </a>
                </li>
              ))}
              {contact.whatsapp_url && (
                <li>
                  <a href={contact.whatsapp_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-forest">
                    <MessageCircle size={14} className="text-gold" /> WhatsApp
                  </a>
                </li>
              )}
            </ul>
            <p className="mt-5 text-xs text-stone">{d.saveLink}</p>
          </div>
        </aside>
      </Container>
      </PageSheet>
    </>
  );
}
