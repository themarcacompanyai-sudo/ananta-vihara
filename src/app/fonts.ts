import { Cinzel, Cormorant_Garamond, Lato, Noto_Sans_Tamil, Noto_Serif_Tamil } from "next/font/google";

/**
 * The original Ananta Vihara type, refined:
 * - Cormorant Garamond for editorial headings (600, with italic for accents);
 * - Cinzel, the original site's display face, for the brand, labels and small capitals;
 * - Lato, the original site's body face, for reading and interface text;
 * - Noto Serif / Sans Tamil for Tamil, picked automatically by :lang(ta).
 */
export const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

export const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-cinzel",
  display: "swap",
});

export const lato = Lato({
  subsets: ["latin"],
  weight: ["300", "400", "700"],
  style: ["normal", "italic"],
  variable: "--font-lato",
  display: "swap",
});

export const tamilSans = Noto_Sans_Tamil({
  subsets: ["tamil"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-tamil-sans",
  display: "swap",
  preload: false,
});

export const tamilSerif = Noto_Serif_Tamil({
  subsets: ["tamil"],
  weight: ["500", "600", "700"],
  variable: "--font-tamil-serif",
  display: "swap",
  preload: false,
});

export const fontVariables = [cormorant.variable, cinzel.variable, lato.variable, tamilSans.variable, tamilSerif.variable].join(" ");
