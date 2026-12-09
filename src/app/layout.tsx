import type { Metadata, Viewport } from "next";
import Link from "next/link";
import AlertBanner from "@/components/AlertBanner";
import "./globals.css";

// every page reads the live weather alert, so nothing is pre-rendered at build time
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "IslandHero — urgent help from your neighbours",
  description: "Ask for urgent help in one box. Verified Heroes near you get it on Telegram in seconds.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#d7263d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AlertBanner />
        <header className="top">
          <div className="in">
            <Link className="logo" href="/">
              <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
                <circle cx="15" cy="15" r="15" fill="currentColor" />
                <path d="M8 16l5 5 9-11" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              IslandHero
            </Link>
            <nav>
              <a className="cta" href="/#ask">Ask for help</a>
              <a href="/me">My requests</a>
              <a className="hide-sm" href="/#requests">Live requests</a>
              <a href="/hero">Become a Hero</a>
            </nav>
          </div>
        </header>
        {children}
        <footer className="band foot-band">
          <div className="wrap">
            <b>IslandHero</b> · neighbours who show up when it matters. Not a replacement for emergency services:
            102 ambulance, 118 fire, 119 police, 191 coast guard.
            <nav className="foot-links" aria-label="About IslandHero">
              <a href="/about">About</a>
              <a href="/privacy">Privacy</a>
              <a href="https://github.com/Adamwaheed/islandhero">Source code</a>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
