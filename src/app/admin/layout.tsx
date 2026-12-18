import type { Metadata } from "next";
import "../globals.css";
import { fontVariables } from "../fonts";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Ananta Vihara Admin" },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body className="min-h-screen bg-[#f6f2ea] font-sans text-charcoal antialiased">{children}</body>
    </html>
  );
}
