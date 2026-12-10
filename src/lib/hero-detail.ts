import { adminHero, teamMessages } from "./hero-chat";
import { phonesHere } from "./presence";
import { HttpError } from "./util";

/** Everything the admin's page about one Hero shows. */
export function heroDetail(id: number) {
  const hero = adminHero(id);
  if (!hero) throw new HttpError(404, "Hero not found.");
  return { hero: { ...hero, here: phonesHere().has(hero.phone) }, messages: teamMessages(id) };
}
