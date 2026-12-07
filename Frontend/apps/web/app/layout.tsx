import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Nunito } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import NetworkBackdrop from "./ui/NetworkBackdrop";
import { SelectMenu } from "./ui/SelectMenu";
import SiteFooter from "./ui/SiteFooter";
import SiteHeader from "./ui/SiteHeader";

// Self-hosted at build time by Next.js; no request to Google from the browser.
const bodyFont = Nunito({ subsets: ["latin"], weight: ["400", "600", "700", "800"], variable: "--font-body" });
const displayFont = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-display" });

export const metadata: Metadata = {
  title: "MetroIsJustABus",
  description: "Urban bus network: lines, stops, timetables and tickets.",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${bodyFont.variable} ${displayFont.variable}`}>
      <body>
        <a href="#content" className="skip-link">
          Skip to content
        </a>
        <NetworkBackdrop />
        <SiteHeader />
        <main id="content" className="page">
          {children}
        </main>
        <SiteFooter />
        <SelectMenu />
      </body>
    </html>
  );
}
