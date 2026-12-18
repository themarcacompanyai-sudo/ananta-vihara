import Image from "next/image";
import { cn } from "@/lib/cn";
import { Reveal } from "./Reveal";

export function SectionHeading({ eyebrow, title, intro, align = "left", light = false, className }: { eyebrow: string; title: string; intro?: string; align?: "left" | "center"; light?: boolean; className?: string }) {
  return (
    <Reveal className={cn("max-w-3xl", align === "center" && "mx-auto text-center", className)}>
      <p className="eyebrow">{eyebrow}</p>
      <div className={cn("rule-gold mt-5", align === "center" && "mx-auto")} />
      <h2 className={cn("display-lg mt-6", light && "!text-ivory")}>{title}</h2>
      {intro && <p className={cn("mt-5 text-[1.02rem] leading-relaxed", light ? "text-ivory/70" : "text-stone")}>{intro}</p>}
    </Reveal>
  );
}

export function Container({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto max-w-[1400px] px-5 md:px-10", className)}>{children}</div>;
}

export function DemoBadge({ label }: { label: string }) {
  return <span className="inline-block bg-gold px-2 py-0.5 text-[0.65rem] font-semibold tracking-wider text-forest-deep uppercase">{label}</span>;
}

export function PageHero({ eyebrow, title, intro, image }: { eyebrow: string; title: string; intro?: string; image?: string }) {
  return (
    <section className="page-mast relative overflow-hidden bg-forest-deep pt-32 pb-14 text-ivory md:pt-40 md:pb-20">
      {image && (
        <Image src={image} alt="" fill priority sizes="100vw" className="object-cover opacity-60 photo-grade" />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-forest-deep via-forest-deep/75 to-transparent" />
      <Container className="relative">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="display-lg mt-5 max-w-4xl !text-ivory">{title}</h1>
          {intro && <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ivory/70">{intro}</p>}
        </div>
      </Container>
    </section>
  );
}
