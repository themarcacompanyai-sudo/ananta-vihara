import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Mail, MapPin, MessageCircle, Navigation, Phone } from "lucide-react";
import { isLocale } from "@/lib/i18n";
import { siteContext } from "@/server/site";
import { alternates } from "@/server/seo";
import { Container, PageHero, PageSheet } from "@/components/site/Section";
import { ContactForm } from "@/components/site/ContactForm";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/contact">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { dict } = await siteContext(lang);
  return { title: dict.contact.title, description: dict.contact.intro, alternates: alternates(lang, "/contact") };
}

export default async function ContactPage({ params }: PageProps<"/[lang]/contact">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { dict, settings } = await siteContext(lang);
  const p = settings.property;
  const c = settings.contact;
  return (
    <>
      <PageHero eyebrow={dict.nav.contact} title={dict.contact.title} intro={dict.contact.intro} />
      <PageSheet>
      <Container className="grid gap-16 py-20 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ContactForm dict={dict.contact} booking={dict.booking} search={dict.search} />
        </div>
        <aside className="space-y-8 lg:col-span-5">
          <ul className="space-y-4">
            {c.phones.map((ph) => (
              <li key={ph}>
                <a href={`tel:${ph.replace(/\s/g, "")}`} className="flex items-center gap-4 font-display text-2xl hover:text-forest">
                  <Phone size={18} className="text-gold" /> {ph}
                </a>
              </li>
            ))}
            {c.whatsapp_url && (
              <li>
                <a href={c.whatsapp_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4 font-display text-2xl hover:text-forest">
                  <MessageCircle size={18} className="text-gold" /> WhatsApp
                </a>
              </li>
            )}
            {c.email && (
              <li>
                <a href={`mailto:${c.email}`} className="flex items-center gap-4 text-lg hover:text-forest">
                  <Mail size={18} className="text-gold" /> {c.email}
                </a>
              </li>
            )}
            <li className="flex gap-4 text-charcoal/85">
              <MapPin size={18} className="mt-1 shrink-0 text-gold" />
              <span>
                {p.address_line}, {p.locality}, {p.region} {p.postal_code}
              </span>
            </li>
          </ul>
          {p.google_maps_url && (
            <a href={p.google_maps_url} target="_blank" rel="noopener noreferrer" className="btn btn-gold">
              <Navigation size={14} /> {dict.location.directions}
            </a>
          )}
          <div className="relative h-80 overflow-hidden rounded-lg bg-cream shadow-soft">
            <iframe
              title="Map showing Ananta Vihara"
              src={`https://www.google.com/maps?q=${encodeURIComponent(`${p.name}, ${p.locality}, ${p.region} ${p.postal_code}`)}&output=embed`}
              className="absolute inset-0 h-full w-full border-0 grayscale-[35%]"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </aside>
      </Container>
      </PageSheet>
    </>
  );
}
