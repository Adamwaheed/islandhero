import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import LogoIcon from "@/components/LogoIcon";
import Presence from "@/components/Presence";

/** The public site's header and footer. The admin area has its own (AdminShell). */
export default function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Presence />
      <header className="top">
        <div className="in">
          <Link className="logo" href="/">
            <LogoIcon size={44} />
            IslandHero
          </Link>
          <nav>
            <a className="cta" href="/">Ask for help</a>
            <a href="/me">My requests</a>
            <a href="/requests">Requests</a>
            <a href="/hero">Become a Hero</a>
          </nav>
          <a className="call" href="tel:102">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z" /></svg>
            Ambulance 102
          </a>
        </div>
      </header>
      {children}
      <footer className="band foot-band">
        <div className="wrap">
          <b>IslandHero</b> · neighbours who show up when it matters. Not a replacement for emergency services:
          102 ambulance, 118 fire, 119 police, 191 coast guard.
          <nav className="foot-links" aria-label="About IslandHero">
            <a href="/terms">Terms of Use</a>
            <a href="/privacy">Privacy Policy</a>
          </nav>
        </div>
      </footer>
      <BottomNav />
    </>
  );
}
