import { Bricolage_Grotesque, Cinzel, Gabarito, Noto_Sans_Tamil, Noto_Serif_Tamil } from "next/font/google";

/**
 * The Ananta Vihara type, from the client's approved design:
 * - Bricolage Grotesque for headings;
 * - Gabarito for reading and interface text;
 * - Cinzel for accent words, labels and small capitals;
 * - Noto Serif / Sans Tamil for Tamil, picked automatically by :lang(ta).
 */
export const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: "variable",
  axes: ["opsz"],
  variable: "--font-bricolage",
  display: "swap",
});

export const gabarito = Gabarito({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-gabarito",
  display: "swap",
});

export const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-cinzel",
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

export const fontVariables = [bricolage.variable, gabarito.variable, cinzel.variable, tamilSans.variable, tamilSerif.variable].join(" ");
