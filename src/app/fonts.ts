import { Cormorant_Garamond, Manrope, Noto_Sans_Tamil, Noto_Serif_Tamil } from "next/font/google";

export const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  // 700 for hero, brand and major section titles; 600 for headings and card titles.
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

export const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-manrope",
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
  // Tamil headings: 600 for standard headings, 700 for hero and section titles.
  weight: ["600", "700"],
  variable: "--font-tamil-serif",
  display: "swap",
  preload: false,
});

export const fontVariables = [cormorant.variable, manrope.variable, tamilSans.variable, tamilSerif.variable].join(" ");
