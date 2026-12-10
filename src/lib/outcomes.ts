/** How a request ended, in words the public sees. Used by the server and the pages alike. */
export const OUTCOMES = {
  hero: { status: "done", text: "A Hero helped" },
  team: { status: "done", text: "The IslandHero team helped" },
  council: { status: "done", text: "The island council helped" },
  other: { status: "done", text: "Someone else helped" },
  no_reply: { status: "cancelled", text: "We couldn’t reach the person who asked" },
  no_hero: { status: "cancelled", text: "We couldn’t find a Hero who could help" },
  services: { status: "cancelled", text: "Passed to the emergency services" },
  not_needed: { status: "cancelled", text: "Help was no longer needed" },
  duplicate: { status: "cancelled", text: "Asked twice, so we kept the other request" },
} as const;

export type Outcome = keyof typeof OUTCOMES;
export const NOTE_MAX = 280;

/** The choices for a request that is being finished. "A Hero helped" needs a Hero. */
export const outcomesFor = (status: string, hasHero: boolean): Outcome[] =>
  (Object.keys(OUTCOMES) as Outcome[]).filter((k) => OUTCOMES[k].status === status && (k !== "hero" || hasHero));

/** Also covers requests finished before outcomes were recorded. */
export function outcomeText(r: { status: string; outcome: string | null; hero: string | null }): string {
  if (r.outcome && r.outcome in OUTCOMES) return OUTCOMES[r.outcome as Outcome].text;
  if (r.status === "done") return r.hero ? OUTCOMES.hero.text : "Resolved";
  return "Closed by the IslandHero team";
}
