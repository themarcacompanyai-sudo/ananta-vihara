import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { siteContext } from "@/server/site";
import { POLICY_SLUGS, policyDocument, type PolicySlug } from "@/server/policies";
import { alternates } from "@/server/seo";
import { Container, PageSheet } from "@/components/site/Section";

export const dynamic = "force-dynamic";

const isPolicy = (s: string): s is PolicySlug => (POLICY_SLUGS as readonly string[]).includes(s);

export async function generateMetadata({ params }: PageProps<"/[lang]/policies/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang) || !isPolicy(slug)) return {};
  const { settings } = await siteContext(lang);
  const doc = policyDocument(slug, settings);
  const first = doc.sections.flatMap((s) => s.p).find((p) => p.length > 40) ?? doc.title;
  const description = first.length > 160 ? `${first.slice(0, 157).replace(/\s+\S*$/, "")}…` : first;
  return { title: doc.title, description, alternates: alternates(lang, `/policies/${slug}`) };
}

export default async function PolicyPage({ params }: PageProps<"/[lang]/policies/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang) || !isPolicy(slug)) notFound();
  const { settings, dict } = await siteContext(lang);
  const doc = policyDocument(slug, settings);
  return (
    <>
      <section className="cine-mast is-compact">
        <Container className="w-full max-w-3xl">
          <p className="eyebrow">{dict.footer.policies}</p>
          <h1 className="type-page cine-mast-title mt-4">{doc.title}</h1>
        </Container>
      </section>
      <PageSheet>
      <Container className="max-w-3xl py-16">
        {lang === "ta" && <p className="mb-10 rounded-md border-l-2 border-gold bg-cream px-4 py-3 text-sm">கொள்கைகளின் தமிழ் பதிப்பு மதிப்பாய்வில் உள்ளது — ஆங்கிலப் பதிப்பு காட்டப்படுகிறது.</p>}
        <div lang="en" className="space-y-12">
          {doc.sections.map((s) => (
            <section key={s.h}>
              <h2 className="type-card">{s.h}</h2>
              <div className="mt-4 space-y-3 leading-[1.85] text-charcoal/85">{s.p.map((p) => <p key={p}>{p}</p>)}</div>
            </section>
          ))}
        </div>
      </Container>
      </PageSheet>
    </>
  );
}
