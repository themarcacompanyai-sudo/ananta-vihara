import type { Metadata, Viewport } from "next";
import "../globals.css";
import "../admin.css";
import "../avx.css";
import { fontVariables } from "../fonts";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Ananta Vihara Admin" },
  robots: { index: false, follow: false },
  // The admin can be installed as an app; the public website can't.
  manifest: "/admin-app/manifest.json",
  appleWebApp: { capable: true, title: "AV Admin", statusBarStyle: "default" },
  icons: { apple: "/admin-app/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#1e293d", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body className="adm min-h-screen antialiased">{children}</body>
    </html>
  );
}
