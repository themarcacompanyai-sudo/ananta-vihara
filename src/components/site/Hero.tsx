import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Route } from "lucide-react";
import { localePath, type Dictionary, type Locale } from "@/lib/i18n";

export function Hero({
  locale,
  dict,
}: {
  locale: Locale;
  dict: Dictionary["hero"];
}) {
  const tamil = locale === "ta";
  return (
    <section className="dawn relative isolate flex items-center overflow-hidden bg-forest-deep text-ivory">
      <Image
        src="/images/nearby/temple-dawn.png"
        alt=""
        fill
        priority
        sizes="(max-width: 1440px) 1720px, 100vw"
        className="absolute -z-20 object-cover"
      />
      <div className="relative mx-auto w-full max-w-[1440px] px-[6vw] pt-32 pb-24 md:pt-40 md:pb-28">
        <p className="eyebrow flex items-center gap-4 !text-[#efcf94]">
          <span className="h-px w-10 bg-current" />
          {tamil ? "தென் தமிழகம்" : "Southern Tamil Nadu"}
        </p>
        <h1 className="mt-7 !text-ivory">
          {tamil ? "நவ திருப்பதி" : "The temples of"}
          <em className="block text-[#f3d297]">
            {tamil ? "யாத்திரை" : "Nava Tirupati"}
          </em>
        </h1>
        <p className="mt-6 max-w-[31rem] text-base leading-[1.75] text-white/90 md:text-[1.08rem]">
          {dict.sub}
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link href={localePath(locale, "/temples")} className="btn btn-gold">
            {dict.ctaStay}
            <ArrowRight size={17} />
          </Link>
          <Link
            href={localePath(locale, "/journey-planner")}
            className="btn btn-ghost-light"
          >
            <Route size={17} />
            {dict.ctaJourneys}
          </Link>
        </div>
      </div>
      <small className="absolute right-[6vw] bottom-6 text-[11px] tracking-wide text-white/80">
        {tamil ? "கற்பனை ஓவியம்" : "Artist’s impression"} ·{" "}
        {tamil ? "கோயில் குளம்" : "Temple tank at dawn"}
      </small>
    </section>
  );
}
