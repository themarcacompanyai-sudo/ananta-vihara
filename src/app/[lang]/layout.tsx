import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import "../globals.css";
import "../av.css";
import "../av-pages.css";
import { fontVariables } from "../fonts";
import { getDictionary, isLocale, LOCALES, type Locale } from "@/lib/i18n";
import { siteContext } from "@/server/site";
import { env, integrations } from "@/server/env";
import { PageViewTracker } from "@/components/site/PageViewTracker";
import { ConciergeLauncher } from "@/components/concierge/ConciergeLauncher";
import { RouteLoader } from "@/components/site/RouteLoader";
import { Suspense } from "react";
import { getCinematicPlan } from "@/server/services/cinematic";
import { BackgroundTransitionProvider } from "@/components/cinematic/BackgroundTransitionProvider";
import { MotionDirector } from "@/components/cinematic/MotionDirector";
import { MotionTierScript } from "@/components/cinematic/MotionTierScript";
import { listPublishedRooms } from "@/server/services/rooms";
import { pick, localePath } from "@/lib/i18n";
import { IconSprite } from "@/components/av/Icons";
import { Announce, MobileBar, SiteHeader, type ChromeContact } from "@/components/av/Chrome";
import { SiteFooter } from "@/components/av/SiteFooter";
import { AvRuntime } from "@/components/av/AvRuntime";
import { waLabel } from "@/lib/whatsapp-request";
import { BookingModal, type BookRoom } from "@/components/av/BookingModal";
import { GalleryModal, type PhotoSet } from "@/components/av/GalleryModal";
import { avCopy } from "@/components/av/copy";
import { CopyProvider } from "@/components/av/CopyProvider";
import { ROOM_COLORS, siteMedia } from "@/components/av/media";
import { clock } from "@/components/av/temple-guide";

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export const viewport: Viewport = { themeColor: "#1E293D", width: "device-width", initialScale: 1 };

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const locale: Locale = isLocale(lang) ? lang : "en";
  const d = getDictionary(locale).meta;
  return {
    metadataBase: new URL(env().APP_URL),
    title: { default: d.defaultTitle, template: `%s · ${d.siteName}` },
    description: d.defaultDescription,
    applicationName: d.siteName,
    openGraph: { siteName: d.siteName, locale: locale === "ta" ? "ta_IN" : "en_IN", type: "website", images: ["/images/property/courtyard-2.jpeg"] },
    twitter: { card: "summary_large_image" },
    robots: env().APP_ENV === "production" ? { index: true, follow: true } : { index: false, follow: false },
    verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
  };
}

export default async function SiteLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ settings, dict }, plan, rooms] = await Promise.all([siteContext(lang), getCinematicPlan(), listPublishedRooms()]);
  const av = avCopy(lang, settings.site_copy);
  const phones = settings.contact.phones;
  const whatsapp = settings.contact.whatsapp || phones[0] || "";
  const callPhone = phones[1] ?? phones[0] ?? "";
  const contact: ChromeContact = {
    whatsapp,
    whatsappLabel: waLabel(whatsapp, phones),
    phone: callPhone,
    phoneLabel: callPhone.replace(/^\+91\s*/, ""),
    checkIn: clock(settings.booking.check_in_time),
    checkOut: clock(settings.booking.check_out_time),
  };
  const bookRooms: BookRoom[] = rooms.map((r, i) => {
    const cover = r.images.find((x) => x.is_cover) ?? r.images[0];
    return {
      id: r.id,
      slug: r.slug,
      name: pick(r, "name", lang),
      flag: r.max_occupancy > 2 ? av.stays.flags[0] : r.max_occupancy === 2 ? av.stays.flags[1] : av.stays.flags[2],
      color: ROOM_COLORS[i % ROOM_COLORS.length],
      pricePaise: r.base_price_paise,
      max: r.max_occupancy,
      image: cover?.url ?? null,
    };
  });
  const photoSets: Record<string, PhotoSet> = {
    gallery: { title: av.gallery.title, images: siteMedia(settings.site_pictures).gallery.map((src, i) => ({ src, alt: `${av.gallery.title} ${i + 1}` })) },
    ...Object.fromEntries(rooms.map((r) => [r.slug, { title: pick(r, "name", lang), images: r.images.map((x) => ({ src: x.url, alt: pick(x, "alt", lang) })) }])),
  };
  const gaId = process.env.NEXT_PUBLIC_GA_ID;

  return (
    // suppressHydrationWarning: MotionTierScript sets data-motion on <html> before React hydrates.
    <html lang={lang} className={`${fontVariables} antialiased`} suppressHydrationWarning>
      <body className="av-site min-h-screen">
        <MotionTierScript />
        <BackgroundTransitionProvider plan={plan} locale={lang}>
        <MotionDirector />
        <IconSprite />
        <AvRuntime />
        <Suspense fallback={null}>
          <RouteLoader />
        </Suspense>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:bg-forest focus:px-4 focus:py-2 focus:text-white focus:rounded-full">
          Skip to content
        </a>
        <CopyProvider changes={{ [lang]: settings.site_copy[lang] ?? {} }}>
        <Announce locale={lang} contact={contact} />
        <SiteHeader locale={lang} contact={contact} />
        <main id="main">{children}</main>
        <SiteFooter locale={lang} settings={settings} />
        <MobileBar locale={lang} contact={contact} />
        <BookingModal
          locale={lang}
          rooms={bookRooms}
          times={{ in: contact.checkIn, out: contact.checkOut }}
          whatsapp={whatsapp}
          whatsappLabel={contact.whatsappLabel}
          policyHref={localePath(lang, "/policies/cancellation")}
          paymentsReady={integrations.razorpay()}
          requests={settings.desk.booking_mode === "both"}
        />
        </CopyProvider>
        <GalleryModal sets={photoSets} labels={av.gallery} />
        {settings.features.ai_concierge && integrations.ai() && <ConciergeLauncher locale={lang} dict={dict.concierge} />}
        <PageViewTracker locale={lang} />
        {gaId && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
            <Script id="ga4" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${gaId}',{anonymize_ip:true});`}</Script>
          </>
        )}
        <Analytics />
        </BackgroundTransitionProvider>
      </body>
    </html>
  );
}
