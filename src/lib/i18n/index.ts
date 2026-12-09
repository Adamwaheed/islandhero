import { dv, DV_LIMIT, DV_SERVER_ERRORS } from "./dv";
import { en, SERVER_ERRORS, type Dict } from "./en";

export type Lang = "en" | "dv";
export type { Dict };
export const LANGS: Lang[] = ["en", "dv"];
export const LANG_COOKIE = "lang";
export const DICTS: Record<Lang, Dict> = { en, dv };

export const isLang = (v: unknown): v is Lang => v === "en" || v === "dv";
/** Dhivehi is written right to left. */
export const dirOf = (lang: Lang) => (lang === "dv" ? "rtl" : "ltr");

/** "5 min ago", "3 h ago" … in the page's language. */
export function ago(t: number, d: Dict = en) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return d.time.justNow;
  if (m < 60) return d.time.minAgo(m);
  const h = Math.round(m / 60);
  return h < 24 ? d.time.hAgo(h) : d.time.dAgo(Math.round(h / 24));
}

/** Server error messages are English; show the Dhivehi version when the page is in Dhivehi. */
export function translateError(msg: string, lang: Lang): string {
  if (lang !== "dv") return msg;
  const i = (SERVER_ERRORS as readonly string[]).indexOf(msg);
  if (i >= 0) return DV_SERVER_ERRORS[i];
  const m = /^Too many codes (sent to this number|asked for from this connection|asked for from this network)\. Please try again (later today|in (\d+) minutes|in a minute)\.$/.exec(msg);
  if (m) {
    const who = m[1].startsWith("sent") ? DV_LIMIT.phone : m[1].endsWith("connection") ? DV_LIMIT.ip : DV_LIMIT.net;
    const when = m[2] === "later today" ? DV_LIMIT.later : m[3] ? DV_LIMIT.minutes(Number(m[3])) : DV_LIMIT.minute;
    return `${who} ${when}`;
  }
  return msg; // anything new stays in English rather than being lost
}
