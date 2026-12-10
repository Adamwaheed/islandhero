"use client";
import { useT } from "./Lang";
import { useEffect, useState } from "react";

const PATH = "/hero";

/**
 * "Invite your neighbours": share the Become-a-Hero page with a ready-made message in the page's language.
 * WhatsApp, Viber, Telegram, Facebook and X open with the message; "Copy link" is for Instagram, TikTok or
 * anything else; on phones that support it, "Share" opens the phone's own share menu with every app installed.
 * Plain links only: nothing is loaded from those services until someone taps a button.
 */
export default function ShareButtons({ compact = false }: { compact?: boolean }) {
  const t = useT().share;
  const MESSAGE = t.heroMsg;
  // the same address on the server and in the first browser render; the real one once the page has loaded
  const [origin, setOrigin] = useState("https://islandhero.org");
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [byHand, setByHand] = useState(false);
  useEffect(() => {
    setOrigin(window.location.origin);
    setCanShare(typeof navigator.share === "function");
  }, []);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const url = `${origin}${PATH}`;
  const e = encodeURIComponent;
  const both = e(`${MESSAGE} ${url}`);
  const links = [
    { name: "WhatsApp", href: `https://wa.me/?text=${both}` },
    { name: "Viber", href: `viber://forward?text=${both}` },
    { name: "Telegram", href: `https://t.me/share/url?url=${e(url)}&text=${e(MESSAGE)}` },
    { name: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}` },
    { name: "X", href: `https://x.com/intent/post?text=${e(MESSAGE)}&url=${e(url)}` },
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setByHand(true); // browsers that don't let a page copy
    }
  };
  const share = () => navigator.share({ title: "IslandHero", text: MESSAGE, url }).catch(() => { /* closed the menu */ });

  return (
    <section className={`share${compact ? " compact" : ""}`} aria-label={t.h}>
      {compact ? <h4>{t.h}</h4> : <h2>{t.h}</h2>}
      {!compact && <p className="muted">{t.p}</p>}
      {canShare && <button type="button" className="btn teal share-native" onClick={share}>{t.native}</button>}
      <div className="share-row">
        {links.map((l) => <a key={l.name} href={l.href} target="_blank" rel="noopener noreferrer">{l.name}</a>)}
        <button type="button" onClick={copy}>{copied ? t.copied : t.copy}</button>
      </div>
      {byHand && <p className="muted" style={{ overflowWrap: "anywhere", userSelect: "all" }} dir="ltr">{url}</p>}
      <p className="share-live" aria-live="polite">{copied ? t.copied : ""}</p>
    </section>
  );
}
