import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { isLocale, localePath, t } from "@/lib/i18n";
import { formatDate, todayIST } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { siteContext } from "@/server/site";
import { authMode, ensureProfile, getSessionUser } from "@/server/auth/session";
import { accountBookings, accountProfile, savedItineraries, savedTemples, supportRequests, type AccountBooking } from "@/server/services/account";
import { savedJourneys } from "@/server/services/journey";
import { Container, PageSheet } from "@/components/site/Section";
import { BookingLookup, ProfileForm, SignInForm, SignOutButton, SupportForm } from "@/components/account/forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your account", robots: { index: false } };

export default async function AccountPage({ params, searchParams }: PageProps<"/[lang]/account">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const { dict } = await siteContext(lang);
  const A = dict.account;
  const user = await getSessionUser();
  const mode = authMode();
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : undefined;

  if (!user) {
    return (
      <>
        <section className="cine-mast is-compact">
          <Container className="w-full">
            <h1 className="type-page cine-mast-title">{A.title}</h1>
          </Container>
        </section>
        <PageSheet>
        <Container className="grid gap-12 py-16 lg:grid-cols-2">
          <section className="rounded-lg bg-white p-8 shadow-soft">
            <h2 className="type-card">{A.lookupTitle}</h2>
            <p className="mt-2 mb-6 text-sm text-stone">{A.lookupIntro}</p>
            <BookingLookup dict={A} locale={lang} />
          </section>
          <section className="p-8">
            <h2 className="type-card">{A.signIn}</h2>
            {sp.error === "link" && <p className="mt-3 text-sm text-red-800">{A.linkError}</p>}
            {mode === "unconfigured" ? (
              <p className="mt-4 text-sm text-stone">{A.notAvailable}</p>
            ) : (
              <>
                <p className="mt-2 mb-6 text-sm text-stone">{A.signInIntro}</p>
                <SignInForm dict={A} devMode={mode === "dev"} next={next} />
              </>
            )}
          </section>
        </Container>
        </PageSheet>
      </>
    );
  }

  await ensureProfile(user);
  const [bookings, profile, temples, itineraries, journeys, requests] = await Promise.all([accountBookings(user), accountProfile(user), savedTemples(user), savedItineraries(user), savedJourneys(user), supportRequests(user)]);
  const today = todayIST();
  const upcoming = bookings.filter((b) => b.check_out >= today && !["cancelled", "expired", "no_show"].includes(b.status)).reverse();
  const past = bookings.filter((b) => !upcoming.includes(b));
  const statusLabel: Record<string, string> = {
    pending_payment: dict.booking.pendingTitle,
    requested: dict.booking.requestedTitle,
    confirmed: dict.booking.confirmedTitle,
    cancelled: dict.booking.cancelledTitle,
    expired: dict.booking.expiredTitle,
  };

  const list = (items: AccountBooking[]) =>
    items.length === 0 ? (
      <p className="text-sm text-stone">{A.none}</p>
    ) : (
      <ul className="divide-y divide-mist border-y border-mist">
        {items.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div>
              <p className="font-mono text-xs tracking-[0.2em] text-gold">{b.reference}</p>
              <p className="font-display text-2xl">{lang === "ta" && b.room_name_ta ? b.room_name_ta : b.room_name_en}</p>
              <p className="text-sm text-stone">
                {formatDate(b.check_in, lang)} → {formatDate(b.check_out, lang)} · {statusLabel[b.status] ?? b.status}
              </p>
            </div>
            <div className="text-right">
              <p className="font-display text-xl">{formatINR(b.total_paise, lang)}</p>
              <p className="text-xs text-stone">
                {dict.booking.paid}: {formatINR(b.amount_paid_paise, lang)}
              </p>
              <Link href={`${localePath(lang, `/booking/${b.reference}`)}?token=${encodeURIComponent(b.manage_token)}`} className="mt-2 inline-flex items-center gap-1 text-sm text-forest underline">
                {A.view} <ArrowUpRight size={14} />
              </Link>
            </div>
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <section className="cine-mast is-compact">
        <Container className="flex w-full flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="type-page cine-mast-title">{A.title}</h1>
            <p className="mt-3 text-sm text-stone">{t(A.signedInAs, { email: user.email })}</p>
          </div>
          <SignOutButton label={A.signOut} locale={lang} />
        </Container>
      </section>
      <PageSheet>
      <Container className="space-y-16 py-16">
        <section>
          <h2 className="display-md mb-6">{A.upcoming}</h2>
          {list(upcoming)}
        </section>
        {past.length > 0 && (
          <section>
            <h2 className="display-md mb-6">{A.past}</h2>
            {list(past)}
          </section>
        )}
        <div className="grid gap-12 md:grid-cols-2">
          <section>
            <h2 className="eyebrow mb-4">{A.savedTemples}</h2>
            {temples.length ? (
              <ul className="space-y-2">
                {temples.map((tp) => (
                  <li key={tp.slug}>
                    <Link href={localePath(lang, `/temples/${tp.slug}`)} className="font-display text-xl hover:text-forest">
                      {lang === "ta" && tp.name_ta ? tp.name_ta : tp.name_en}
                    </Link>
                    <span className="ml-2 text-sm text-stone">{tp.town}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-stone">{A.noneSaved}</p>
            )}
          </section>
          <section>
            <h2 className="eyebrow mb-4">{A.itineraries}</h2>
            {itineraries.length + journeys.length ? (
              <ul className="space-y-2">
                {journeys.map((x) => (
                  <li key={x.share_token}>
                    <Link href={localePath(lang, `/journey-planner/j/${x.share_token}`)} className="font-display text-xl hover:text-forest">
                      {x.title}
                    </Link>
                    <span className="ml-2 text-sm text-stone">{formatDate(x.date, lang)}</span>
                  </li>
                ))}
                {itineraries.map((it) => (
                  <li key={it.share_token}>
                    <Link href={localePath(lang, `/journey-planner/i/${it.share_token}`)} className="font-display text-xl hover:text-forest">
                      {it.title}
                    </Link>
                    {it.travel_date && <span className="ml-2 text-sm text-stone">{formatDate(it.travel_date, lang)}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-stone">{A.noneSaved}</p>
            )}
          </section>
        </div>
        <section className="rounded-lg bg-white p-8 shadow-soft">
          <h2 className="eyebrow mb-6">{A.profile}</h2>
          <ProfileForm dict={A} initial={{ fullName: profile?.full_name ?? "", phone: profile?.phone ?? "", preferredLanguage: profile?.preferred_language ?? lang }} />
        </section>
        <section>
          <h2 className="display-md">{A.support}</h2>
          <p className="mt-2 mb-6 text-sm text-stone">{A.supportIntro}</p>
          <SupportForm dict={A} references={bookings.map((b) => b.reference)} />
          {requests.length > 0 && (
            <div className="mt-10">
              <h3 className="eyebrow mb-3">{A.requests}</h3>
              <ul className="divide-y divide-mist text-sm">
                {requests.map((r) => (
                  <li key={r.id} className="flex justify-between py-3">
                    <span>{r.subject}</span>
                    <span className="text-stone">{(A.statuses as Record<string, string>)[r.status] ?? r.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </Container>
      </PageSheet>
    </>
  );
}
