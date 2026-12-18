"use client";

import Image from "next/image";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/cn";

export function RoomGallery({ images }: { images: { url: string; alt: string }[] }) {
  const [i, setI] = useState(0);
  if (!images.length) return null;
  return (
    <div>
      <div className="relative aspect-[16/10] overflow-hidden bg-cream">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={images[i].url} className="absolute inset-0" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}>
            <Image src={images[i].url} alt={images[i].alt} fill priority={i === 0} sizes="(min-width:1024px) 60vw, 100vw" className="object-cover photo-grade" />
          </motion.div>
        </AnimatePresence>
      </div>
      {images.length > 1 && (
        <div className="mt-3 grid grid-cols-5 gap-3" role="tablist" aria-label="Room photos">
          {images.map((im, idx) => (
            <button key={im.url} type="button" role="tab" aria-selected={i === idx} aria-label={im.alt || `Photo ${idx + 1}`} onClick={() => setI(idx)} className={cn("relative aspect-[4/3] overflow-hidden transition-opacity duration-500", i === idx ? "opacity-100 ring-2 ring-gold ring-offset-2 ring-offset-ivory" : "opacity-55 hover:opacity-90")}>
              <Image src={im.url} alt="" fill sizes="15vw" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
