"use client";
import { useEffect, useState } from "react";
import { useT } from "./Lang";

/**
 * "Invite your neighbours": share the Become-a-Hero page with a ready-made message in the page's language.
 * WhatsApp, Viber, Telegram, Facebook and X open with the message; "Copy link" is for Instagram, TikTok or
 * anything else; on phones that support it, "Share…" opens the phone's own share menu with every app installed.
 * Plain links only: nothing is loaded from those services until someone taps a button.
 */
export default function ShareButtons({ path = "/hero", compact = false }: { path?: string; compact?: boolean }) {
  const t = useT().share;
  // the same address on the server and in the first browser render; the real one once the page has loaded
  const [origin, setOrigin] = useState("https://islandhero.org");
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setOrigin(window.location.origin);
    setCanShare(typeof navigator.share === "function");
  }, []);

  const url = `${origin}${path}`;
  const text = t.heroMsg;
  const both = `${text} ${url}`;
  const e = encodeURIComponent;
  const links = [
    { name: "WhatsApp", cls: "wa", href: `https://wa.me/?text=${e(both)}` },
    { name: "Viber", cls: "vb", href: `viber://forward?text=${e(both)}` },
    { name: "Telegram", cls: "tg", href: `https://t.me/share/url?url=${e(url)}&text=${e(text)}` },
    { name: "Facebook", cls: "fb", href: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}` },
    { name: "X", cls: "x", href: `https://x.com/intent/post?text=${e(text)}&url=${e(url)}` },
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // older browsers: select the address so it can be copied by hand
      const box = document.createElement("textarea");
      box.value = url; document.body.appendChild(box); box.select();
      try { document.execCommand("copy"); } catch { /* the address is still shown below */ }
      box.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };
  const share = () => navigator.share({ title: "IslandHero", text, url }).catch(() => { /* closed the menu */ });

  return (
    <div className={`share${compact ? " compact" : ""}`}>
      {!compact && <h2 className="h3">{t.h}</h2>}
      {compact ? <p className="lbl">📣 {t.h}</p> : <p className="muted">{t.p}</p>}
      {canShare && <button type="button" className="btn teal share-native" onClick={share}>↗ {t.native}</button>}
      <div className="share-row" role="group" aria-label={t.label}>
        {links.map((l) => (
          <a key={l.name} className={`share-btn ${l.cls}`} href={l.href} target="_blank" rel="noopener noreferrer">{l.name}</a>
        ))}
        <button type="button" className="share-btn copy" onClick={copy}>{copied ? `✓ ${t.copied}` : t.copy}</button>
      </div>
      <p className="small muted share-url" dir="ltr">{url}</p>
      <p className="sr-only" aria-live="polite">{copied ? t.copied : ""}</p>
    </div>
  );
}
