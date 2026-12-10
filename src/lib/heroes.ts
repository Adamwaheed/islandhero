import { HttpError } from "./util";

/**
 * How a Hero can help. In person: goes out on their own island. By phone: calls people from anywhere,
 * and is the only kind of Hero alerted during a red weather warning.
 * The role is self-declared and always shown that way; island councils may verify roles later.
 */
export const ROLES = ["counsellor", "doctor", "nurse", "psychologist", "pharmacist", "social_worker", "storyteller", "sheikh"] as const;
export type Role = (typeof ROLES)[number];
export const LANGS = ["dv", "en", "bn", "hi", "ne"] as const;

export type HeroOptions = { inPerson: boolean; byPhone: boolean; role: Role | ""; langs: string[] };

/** Check the "How can you help?" part of the Hero form. Old forms send nothing: in person only. */
export function parseHeroOptions(body: Record<string, unknown>): HeroOptions {
  const inPerson = body.inPerson === undefined ? true : body.inPerson === true;
  const byPhone = body.byPhone === true;
  if (!inPerson && !byPhone) throw new HttpError(400, "Choose at least one way you can help.");
  const role = body.role ? String(body.role) : "";
  if (role && !(ROLES as readonly string[]).includes(role)) throw new HttpError(400, "Please choose a role from the list.");
  const raw = Array.isArray(body.langs) ? body.langs.map(String) : [];
  if (raw.some((l) => !(LANGS as readonly string[]).includes(l))) throw new HttpError(400, "Please choose languages from the list.");
  // a role and languages only mean something for phone help
  return { inPerson, byPhone, role: byPhone ? (role as Role | "") : "", langs: byPhone ? LANGS.filter((l) => raw.includes(l)) : [] };
}

/** "nurse" -> "nurse, self-declared" style text is built by callers; this is the English word for Telegram/SMS. */
export const ROLE_WORD: Record<string, string> = {
  counsellor: "counsellor", doctor: "doctor", nurse: "nurse / health worker", psychologist: "psychologist",
  pharmacist: "pharmacist", social_worker: "social worker", storyteller: "story teller for children", sheikh: "Islamic sheikh",
};
