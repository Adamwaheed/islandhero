import { en, type Dict } from "./en";

/*
 * The site is English only. (A Dhivehi version was removed; the plumbing below stays so a language can be added
 * again later: add its dictionary to DICTS and widen Lang.)
 */
export type Lang = "en";
export type { Dict };
export const LANGS: Lang[] = ["en"];
export const LANG_COOKIE = "lang";
export const DICTS: Record<Lang, Dict> = { en };

export const isLang = (v: unknown): v is Lang => v === "en";
export const dirOf = (_lang: Lang) => "ltr" as const;

/** "5 min ago", "3 h ago" … */
export function ago(t: number, d: Dict = en) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return d.time.justNow;
  if (m < 60) return d.time.minAgo(m);
  const h = Math.round(m / 60);
  return h < 24 ? d.time.hAgo(h) : d.time.dAgo(Math.round(h / 24));
}

/** Server error messages are shown as they are (English). */
export function translateError(msg: string, _lang: Lang = "en"): string {
  return msg;
}
