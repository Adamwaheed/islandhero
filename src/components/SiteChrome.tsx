import Link from "next/link";
import AlertBanner from "@/components/AlertBanner";
import BottomNav from "@/components/BottomNav";
import { LangSwitch } from "@/components/Lang";
import LogoIcon from "@/components/LogoIcon";
import Presence from "@/components/Presence";
import { getDict } from "@/lib/i18n/server";

/** The public site's header and footer. The admin area has its own (AdminShell). */
export default async function SiteChrome({ children }: { children: React.ReactNode }) {
  const t = await getDict();
  return (
    <>
      <Presence />
      <AlertBanner />
      <header className="top">
        <div className="in">
          <Link className="logo" href="/" dir="ltr">
            <LogoIcon size={44} />
            IslandHero
          </Link>
          <nav>
            <a className="cta" href="/">{t.nav.ask}</a>
            <a href="/me">{t.nav.mine}</a>
            <a href="/requests">{t.nav.short.live}</a>
            <a href="/hero">{t.nav.hero}</a>
          </nav>
          <LangSwitch />
          <a className="call" href="tel:102" aria-label={t.sos.ambulance}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z" /></svg>
            102
          </a>
        </div>
      </header>
      {children}
      <footer className="band foot-band">
        <div className="wrap">
          <b>IslandHero</b> · {t.footer.line}
          <nav className="foot-links" aria-label={t.footer.navLabel}>
            <a href="/council">{t.footer.council}</a>
            <a href="/about">{t.footer.about}</a>
            <a href="/terms">{t.x.terms}</a>
            <a href="/privacy">{t.x.privacy}</a>
            <a href="https://github.com/Adamwaheed/islandhero">{t.footer.source}</a>
          </nav>
        </div>
      </footer>
      <BottomNav />
    </>
  );
}
