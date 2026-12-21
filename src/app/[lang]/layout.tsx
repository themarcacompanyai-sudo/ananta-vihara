import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import Script from "next/script";
import "../globals.css";
import { fontVariables } from "../fonts";
import { getDictionary, isLocale, LOCALES, type Locale } from "@/lib/i18n";
import { siteContext } from "@/server/site";
import { env, integrations } from "@/server/env";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { SmoothScroll } from "@/components/site/SmoothScroll";
import { PageViewTracker } from "@/components/site/PageViewTracker";
import { ConciergeLauncher } from "@/components/concierge/ConciergeLauncher";
import { BrandIntro } from "@/components/site/BrandIntro";
import { RouteLoader } from "@/components/site/RouteLoader";
import { Suspense } from "react";
import { getCinematicPlan } from "@/server/services/cinematic";
import { BackgroundTransitionProvider } from "@/components/cinematic/BackgroundTransitionProvider";
import { CinematicBackground } from "@/components/cinematic/CinematicBackground";
import { MotionTierScript } from "@/components/cinematic/MotionTierScript";
import { MotionToggle } from "@/components/cinematic/MotionToggle";
import { ScrollProgressIndicator } from "@/components/cinematic/ScrollProgressIndicator";

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export const viewport: Viewport = { themeColor: "#0B2923", width: "device-width", initialScale: 1 };

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const locale: Locale = isLocale(lang) ? lang : "en";
  const d = getDictionary(locale).meta;
  return {
    metadataBase: new URL(env().APP_URL),
    title: { default: d.defaultTitle, template: `%s · ${d.siteName}` },
    description: d.defaultDescription,
    applicationName: d.siteName,
    openGraph: { siteName: d.siteName, locale: locale === "ta" ? "ta_IN" : "en_IN", type: "website", images: ["/images/nearby/temple-dawn.png"] },
    twitter: { card: "summary_large_image" },
    robots: env().APP_ENV === "production" ? { index: true, follow: true } : { index: false, follow: false },
    verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
  };
}

export default async function SiteLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ settings, dict }, plan] = await Promise.all([siteContext(lang), getCinematicPlan()]);
  const gaId = process.env.NEXT_PUBLIC_GA_ID;

  return (
    // suppressHydrationWarning: MotionTierScript sets data-motion on <html> before React hydrates.
    <html lang={lang} className={`${fontVariables} antialiased`} suppressHydrationWarning>
      <body className="av-site min-h-screen">
        <MotionTierScript />
        <BackgroundTransitionProvider plan={plan} locale={lang}>
        <CinematicBackground />
        <ScrollProgressIndicator />
        <BrandIntro />
        <Suspense fallback={null}>
          <RouteLoader />
        </Suspense>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:bg-gold focus:px-4 focus:py-2 focus:text-forest-deep">
          Skip to content
        </a>
        <Header locale={lang} dict={dict.nav} phone={settings.contact.phones[0] ?? ""} />
        <main id="main">{children}</main>
        <Footer locale={lang} dict={dict} settings={settings} />
        {settings.features.ai_concierge && integrations.ai() && <ConciergeLauncher locale={lang} dict={dict.concierge} />}
        <MotionToggle pauseLabel={dict.cinematic.pauseMotion} playLabel={dict.cinematic.playMotion} />
        <SmoothScroll />
        <PageViewTracker locale={lang} />
        {gaId && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
            <Script id="ga4" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${gaId}',{anonymize_ip:true});`}</Script>
          </>
        )}
        </BackgroundTransitionProvider>
      </body>
    </html>
  );
}
