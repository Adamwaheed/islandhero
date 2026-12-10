import { CATEGORIES, type Category } from "./classify";
import { HttpError } from "./util";

/**
 * The extra, optional parts of a help request, chosen with buttons on the form:
 * - category: the person's own choice (otherwise the text is categorised as before)
 * - urgency: how soon they need help; open requests are listed most urgent first
 * - needs: who is with them (children, older people, …) — shown to Heroes on Telegram only
 * - place: house or landmark — sent only to the Hero who accepts, like the phone number
 */
export const URGENCIES = ["now", "hours", "today"] as const;
export type Urgency = (typeof URGENCIES)[number];
export const NEEDS = ["children", "elderly", "disabled", "unwell"] as const;
export type Need = (typeof NEEDS)[number];
export const PLACE_MAX = 120;

/** Order for lists: "now" first, then "hours", then requests that didn't say, then "today". */
export const urgencyRank = (u: string | null | undefined) => (u === "now" ? 0 : u === "hours" ? 1 : u === "today" ? 3 : 2);

export type Details = { category: Category | null; urgency: Urgency | null; needs: Need[]; place: string };

/** Check the optional fields sent by the form. Unknown values are refused rather than stored. */
export function parseDetails(body: Record<string, unknown>): Details {
  const category = body.category ? String(body.category) : null;
  if (category && !(CATEGORIES as readonly string[]).includes(category)) throw new HttpError(400, "That type of help is not on the list.");
  const urgency = body.urgency ? String(body.urgency) : null;
  if (urgency && !(URGENCIES as readonly string[]).includes(urgency)) throw new HttpError(400, "Please choose how soon from the list.");
  const rawNeeds = Array.isArray(body.needs) ? body.needs.map(String) : [];
  if (rawNeeds.some((n) => !(NEEDS as readonly string[]).includes(n))) throw new HttpError(400, "Please choose who is with you from the list.");
  const needs = NEEDS.filter((n) => rawNeeds.includes(n)); // fixed order, no repeats
  const place = String(body.place ?? "").trim().replace(/\s+/g, " ");
  if (place.length > PLACE_MAX) throw new HttpError(400, `Please keep the house or landmark under ${PLACE_MAX} characters.`);
  return { category: category as Category | null, urgency: urgency as Urgency | null, needs, place };
}
