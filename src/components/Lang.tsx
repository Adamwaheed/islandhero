"use client";
import { createContext, useContext } from "react";
import { DICTS, type Lang } from "@/lib/i18n";

const LangContext = createContext<Lang>("en");

/** Gives client components the page's language (read once on the server from the cookie). */
export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);
export const useT = () => DICTS[useContext(LangContext)];
