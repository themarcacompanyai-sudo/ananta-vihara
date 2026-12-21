import Link from "next/link";
import { Container } from "@/components/site/Section";

export default function NotFound() {
  return (
    <section className="cine-mast">
      <Container className="w-full max-w-3xl text-center">
        <p className="eyebrow">404</p>
        <h1 className="type-page cine-mast-title mt-4">This path leads nowhere.</h1>
        <p className="cine-mast-intro mx-auto mt-5 max-w-xl">The page may have moved, or the link may have expired.</p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn btn-gold">Return home</Link>
          <Link href="/temples" className="btn btn-glass">Explore temples</Link>
        </div>
      </Container>
    </section>
  );
}
