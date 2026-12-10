import { alertAreas } from "./areas";
import { db } from "./db";
import { countHere } from "./presence";

export type PublicRequest = {
  code: string;
  text: string;
  category: string;
  categoryBy: string;
  area: string;
  status: string;
  hero: string | null;
  createdAt: number;
  acceptedAt: number | null;
  doneAt: number | null;
  alerted: number;
  outcome: string | null;
  outcomeNote: string | null;
  /** how soon: "now" | "hours" | "today" | null. Who is with them and the place are never public. */
  urgency: string | null;
  /** the accepting Hero's self-declared role, or null */
  heroRole: string | null;
  /** 1 = posted during a red warning and still with phone helpers only; 2 = sent to everyone after it eased */
  storm: number;
  /** 1 = nobody accepted in time and the person was told by SMS (see lib/escalation.ts) */
  nudged: number;
  /** a council marked this as the same as another request (its code) */
  mergedInto: string | null;
};

export type PublicFeed = { requests: PublicRequest[]; resolved: PublicRequest[]; helped: number; closed: number };

const SELECT = `
SELECT r.code, r.text, r.category, r.category_by AS categoryBy, r.area, r.status,
       CASE WHEN h.id IS NULL THEN NULL ELSE h.nickname || ' from ' || h.area END AS hero,
       r.created_at AS createdAt, r.accepted_at AS acceptedAt, r.done_at AS doneAt, r.urgency, NULLIF(h.role, '') AS heroRole, r.storm, r.nudged_at IS NOT NULL AS nudged, r.merged_into AS mergedInto, r.outcome, r.outcome_note AS outcomeNote,
       (SELECT COUNT(*) FROM notifications n WHERE n.request_id = r.id) AS alerted
FROM requests r LEFT JOIN heroes h ON h.id = r.hero_id`;

/** What everyone sees: who needs help now, and how the finished requests were resolved. */
export function publicFeed(): PublicFeed {
  const pick = (where: string, order: string) =>
    db().prepare(`${SELECT} WHERE r.code IS NOT NULL AND r.removed_at IS NULL AND ${where} ORDER BY ${order} DESC LIMIT 30`).all() as PublicRequest[];
  const count = (status: string) => (db().prepare("SELECT COUNT(*) AS n FROM requests WHERE code IS NOT NULL AND removed_at IS NULL AND status = ?").get(status) as { n: number }).n;
  return {
    requests: pick("r.status IN ('open', 'accepted')", "r.status = 'open' DESC, CASE r.urgency WHEN 'now' THEN 0 WHEN 'hours' THEN 1 WHEN 'today' THEN 3 ELSE 2 END, r.created_at"),
    resolved: pick("r.status IN ('done', 'cancelled')", "COALESCE(r.done_at, r.created_at)"),
    helped: count("done"),
    closed: count("cancelled"),
  };
}

/** All requests made from one phone (for the signed-in "My requests" page). */
export function listRequestsByPhone(phone: string): PublicRequest[] {
  return db().prepare(`${SELECT} WHERE r.phone = ? AND r.code IS NOT NULL AND r.removed_at IS NULL ORDER BY r.created_at DESC LIMIT 100`).all(phone) as PublicRequest[];
}

export function getPublicRequest(code: string): PublicRequest | undefined {
  return db().prepare(`${SELECT} WHERE r.code = ? AND r.removed_at IS NULL`).get(code) as PublicRequest | undefined;
}

export type NetworkData = {
  areas: string[];
  heroes: { id: number; nickname: string; area: string; linked: boolean; helping: boolean; alertedAt: number | null }[];
  open: number;
  online: number; // people with the website open right now
  pending: string[]; // locations where someone is waiting for a Hero
};

export function networkData(): NetworkData {
  // only locations that have at least one Hero get a cluster (there are 370 locations in all)
  const areas = (db()
    .prepare("SELECT a.name FROM areas a WHERE EXISTS (SELECT 1 FROM heroes h WHERE h.area = a.name AND h.removed_at IS NULL) ORDER BY a.sort, a.name")
    .all() as { name: string }[]).map((a) => a.name);
  const heroes = db()
    .prepare(
      `SELECT h.id, h.nickname, h.area, h.chat_id IS NOT NULL AS linked,
        EXISTS (SELECT 1 FROM requests r WHERE r.hero_id = h.id AND r.status = 'accepted') AS helping,
        (SELECT MAX(COALESCE(n.sent_at, r.created_at)) FROM notifications n JOIN requests r ON r.id = n.request_id WHERE n.hero_id = h.id) AS alertedAt
       FROM heroes h WHERE h.removed_at IS NULL ORDER BY h.id`,
    )
    .all() as { id: number; nickname: string; area: string; linked: number; helping: number; alertedAt: number | null }[];
  const open = (db().prepare("SELECT COUNT(*) AS n FROM requests WHERE status = 'open'").get() as { n: number }).n;
  const pending = [...new Set((db().prepare("SELECT DISTINCT area FROM requests WHERE status = 'open' AND code IS NOT NULL").all() as { area: string }[]).flatMap((r) => alertAreas(r.area)))];
  return { areas, heroes: heroes.map((h) => ({ ...h, linked: !!h.linked, helping: !!h.helping })), open, pending, online: countHere() };
}

/** Real numbers for the Become-a-Hero page (no estimates). */
export function heroStats() {
  const one = (sql: string) => (db().prepare(sql).get() as { n: number }).n;
  return {
    heroes: one("SELECT COUNT(*) AS n FROM heroes WHERE chat_id IS NOT NULL"),
    places: one("SELECT COUNT(DISTINCT area) AS n FROM heroes WHERE chat_id IS NOT NULL"),
    helped: one("SELECT COUNT(*) AS n FROM requests WHERE status = 'done'"),
    inProgress: one("SELECT COUNT(*) AS n FROM requests WHERE status = 'accepted'"),
    totalPlaces: one("SELECT COUNT(*) AS n FROM areas"),
  };
}

/** A few well-known places with no Hero yet, shown as dashed rings on the /hero banner. */
export function waitingPlaces(n = 4): string[] {
  const wanted = ["Hulhumalé", "S. Hithadhoo", "Gn. Fuvahmulah", "HDh. Kulhudhuffushi", "GDh. Thinadhoo", "L. Fonadhoo",
    "R. Ugoofaaru", "B. Eydhafushi", "N. Velidhoo", "Th. Veymandoo", "AA. Rasdhoo", "HDh. Vaikaradhoo", "K. Maafushi"];
  const taken = new Set((db().prepare("SELECT DISTINCT area FROM heroes WHERE chat_id IS NOT NULL").all() as { area: string }[]).map((r) => r.area));
  return wanted.filter((w) => !taken.has(w)).slice(0, n);
}
