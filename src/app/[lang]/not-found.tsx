import Link from "next/link";
import { Container } from "@/components/site/Section";

export default function NotFound() {
  return (
    <section className="bg-forest-deep pt-40 pb-32 text-ivory">
      <Container className="max-w-2xl text-center">
        <p className="eyebrow !text-gold">404</p>
        <h1 className="display-lg mt-4 !text-ivory">This path leads nowhere.</h1>
        <p className="mt-4 text-ivory/70">The page may have moved, or the link may have expired.</p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn btn-gold">Return home</Link>
          <Link href="/temples" className="btn btn-ghost-light">Explore temples</Link>
        </div>
      </Container>
    </section>
  );
}
