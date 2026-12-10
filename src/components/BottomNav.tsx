"use client";
import { usePathname } from "next/navigation";
import { useT } from "./Lang";

const icon = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

/** The menu on phones, where a thumb reaches it. Left out of a chat, which needs the room. */
export default function BottomNav() {
  const path = usePathname();
  const t = useT().nav.short;
  if (path.startsWith("/c/")) return null;
  const on = (p: string) => (path === p ? "page" : undefined);
  return (
    <nav className="bnav" aria-label="Main">
      <a href="/" aria-current={on("/")}><svg {...icon}><path d="M12 20S4 15 4 9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15 12 20 12 20z" /></svg>{t.ask}</a>
      <a href="/requests" aria-current={on("/requests")}><svg {...icon}><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>{t.live}</a>
      <a href="/hero" aria-current={on("/hero")}><svg {...icon}><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></svg>{t.hero}</a>
      <a href="/me" aria-current={on("/me")}><svg {...icon}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>{t.mine}</a>
    </nav>
  );
}
