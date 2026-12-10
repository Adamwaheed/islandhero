import Link from "next/link";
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
        </div>
      </footer>
    </>
  );
}
