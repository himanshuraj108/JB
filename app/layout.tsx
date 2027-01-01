import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./install.css";
export const metadata: Metadata = {
  title: "JebBoli · जेब बोली",
  description:
    "Record income and spending on this device in English or Hindi. रोज़ की कमाई और खर्च का हिसाब रखें।",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/ledger.svg", apple: "/icons/mark-180.png" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#4338ca",
  colorScheme: "only light",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
