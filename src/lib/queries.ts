import { db } from "./db";

export type PublicRequest = {
  code: string;
  text: string;
  category: string;
  categoryBy: string;
  /** how soon: "now" | "hours" | "today" | null. Who is with them and the place are never public. */
  urgency: string | null;
  /** the accepting Hero's self-declared role (counsellor, doctor, nurse, psychologist) or null */
  heroRole: string | null;
  /** 1 = posted during a red warning and still with phone helpers only; 2 = sent to everyone after it eased */
  storm: number;
  /** 1 = nobody accepted in time and the person was told by SMS (see lib/escalation.ts) */
  nudged: number;
  /** a council marked this as the same as another request (its code) */
  mergedInto: string | null;
  area: string;
  status: string;
  hero: string | null;
  createdAt: number;
  acceptedAt: number | null;
  doneAt: number | null;
  alerted: number;
};

const SELECT = `
SELECT r.code, r.text, r.category, r.category_by AS categoryBy, r.urgency, r.area, r.status,
       CASE WHEN h.id IS NULL THEN NULL ELSE h.nickname || ' from ' || h.area END AS hero,
       NULLIF(h.role, '') AS heroRole, r.storm, r.nudged_at IS NOT NULL AS nudged, r.merged_into AS mergedInto,
       r.created_at AS createdAt, r.accepted_at AS acceptedAt, r.done_at AS doneAt,
       (SELECT COUNT(*) FROM notifications n WHERE n.request_id = r.id) AS alerted
FROM requests r LEFT JOIN heroes h ON h.id = r.hero_id`;

export function listPublicRequests(limit = 30): PublicRequest[] {
  return db().prepare(`${SELECT} WHERE r.code IS NOT NULL ORDER BY r.created_at DESC LIMIT ?`).all(limit) as PublicRequest[];
}

/** All requests made from one phone (for the signed-in "My requests" page). */
export function listRequestsByPhone(phone: string): PublicRequest[] {
  return db().prepare(`${SELECT} WHERE r.phone = ? AND r.code IS NOT NULL ORDER BY r.created_at DESC LIMIT 100`).all(phone) as PublicRequest[];
}

export function getPublicRequest(code: string): PublicRequest | undefined {
  return db().prepare(`${SELECT} WHERE r.code = ?`).get(code) as PublicRequest | undefined;
}

export type NetworkData = {
  areas: string[];
  heroes: { id: number; nickname: string; area: string; linked: boolean; helping: boolean; alertedAt: number | null }[];
  open: number;
};

export function networkData(): NetworkData {
  // only locations that have at least one Hero get a cluster (there are 370 locations in all)
  const areas = (db()
    .prepare("SELECT a.name FROM areas a WHERE EXISTS (SELECT 1 FROM heroes h WHERE h.area = a.name) ORDER BY a.sort, a.name")
    .all() as { name: string }[]).map((a) => a.name);
  const heroes = db()
    .prepare(
      `SELECT h.id, h.nickname, h.area, h.chat_id IS NOT NULL AS linked,
        EXISTS (SELECT 1 FROM requests r WHERE r.hero_id = h.id AND r.status = 'accepted') AS helping,
        (SELECT MAX(r.created_at) FROM notifications n JOIN requests r ON r.id = n.request_id WHERE n.hero_id = h.id) AS alertedAt
       FROM heroes h ORDER BY h.id`,
    )
    .all() as { id: number; nickname: string; area: string; linked: number; helping: number; alertedAt: number | null }[];
  const open = (db().prepare("SELECT COUNT(*) AS n FROM requests WHERE status = 'open'").get() as { n: number }).n;
  return { areas, heroes: heroes.map((h) => ({ ...h, linked: !!h.linked, helping: !!h.helping })), open };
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
  const wanted = ["Malé", "Hulhumalé", "S. Hithadhoo", "Gn. Fuvahmulah", "HDh. Kulhudhuffushi", "GDh. Thinadhoo", "L. Fonadhoo",
    "R. Ugoofaaru", "B. Eydhafushi", "N. Velidhoo", "Th. Veymandoo", "AA. Rasdhoo", "HDh. Vaikaradhoo", "K. Maafushi"];
  const taken = new Set((db().prepare("SELECT DISTINCT area FROM heroes WHERE chat_id IS NOT NULL").all() as { area: string }[]).map((r) => r.area));
  return wanted.filter((w) => !taken.has(w)).slice(0, n);
}
