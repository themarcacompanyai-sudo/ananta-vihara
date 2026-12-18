import Image from "next/image";
import { preload } from "react-dom";

/**
 * First-visit brand intro: the logo on deep forest green, a gold ring drawing round it,
 * then the whole layer fades away. Pure CSS, so it runs before hydration and ends even
 * without JavaScript. Shown once per browser session; never blocks clicks; skipped for
 * reduced motion. aria-hidden: it carries no information.
 */
export function BrandIntro() {
  // Cache the route-loader monogram early (tiny, low priority) so it is there on the first navigation.
  preload("/images/brand/monogram-gold.png", { as: "image", fetchPriority: "low" });
  return (
    <>
      {/* suppressHydrationWarning: the inline script below may add a class before React hydrates. */}
      <div id="av-intro" className="av-intro" aria-hidden="true" suppressHydrationWarning>
        <div className="av-intro-mark">
          <svg className="av-intro-ring" viewBox="0 0 200 200" fill="none">
            <circle cx="100" cy="100" r="96" stroke="currentColor" strokeWidth="1" />
          </svg>
          <Image src="/images/brand/logo-ivory.png" alt="" width={496} height={267} loading="eager" className="av-intro-logo" sizes="200px" />
        </div>
        <span className="av-intro-line" />
      </div>
      <script
        // Runs as soon as the overlay is parsed, before it is painted: skip it on repeat views this session.
        dangerouslySetInnerHTML={{
          __html: `try{var i=document.getElementById("av-intro");if(sessionStorage.getItem("av-intro"))i.classList.add("is-seen");else sessionStorage.setItem("av-intro","1")}catch(e){}`,
        }}
      />
    </>
  );
}
