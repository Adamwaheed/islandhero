/*
 * Malé's four wards are locations of their own. People who joined before that are still under plain "Malé", which
 * can't be chosen any more. Nobody should miss an alert because of it: "Malé" counts as every ward.
 */
export const MALE = "Malé";
export const MALE_WARDS = ["Henveiru (Malé)", "Galolhu (Malé)", "Machchangolhi (Malé)", "Maafannu (Malé)"];

/** Heroes of which locations are alerted about a request here (and the other way round). */
export function alertAreas(area: string): string[] {
  if (area === MALE) return [MALE, ...MALE_WARDS];
  return MALE_WARDS.includes(area) ? [area, MALE] : [area];
}

/** Whom "everyone in this place" means: Malé is the whole island, a ward only itself. */
export const groupAreas = (area: string): string[] => (area === MALE ? [MALE, ...MALE_WARDS] : [area]);
