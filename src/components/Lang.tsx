"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext } from "react";
import { DICTS, LANG_COOKIE, type Lang } from "@/lib/i18n";

const LangContext = createContext<Lang>("en");

/** Gives client components the page's language (read once on the server from the cookie). */
export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);
export const useT = () => DICTS[useContext(LangContext)];

/** Header button: switches between English and Dhivehi and remembers the choice for a year. */
export function LangSwitch() {
  const lang = useLang();
  const t = DICTS[lang];
  const router = useRouter();
  const next: Lang = lang === "dv" ? "en" : "dv";
  return (
    <button
      type="button"
      className="langsw"
      lang={next}
      aria-label={t.nav.switchLabel}
      onClick={() => {
        document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
    >
      {t.nav.switchTo}
    </button>
  );
}
