import crypto from "node:crypto";
import { db, listAreas, now, type RequestRow } from "./db";
import { HttpError, normalizePhone } from "./util";

/**
 * Island councils. A council signs up on /council (name, official email, the places it covers, and the
 * first coordinator, who confirms their phone by SMS code). It starts "pending" and shows a reference
 * code (C-1001). The council then emails IslandHero from its official address (COUNCIL_APPROVAL_EMAIL);
 * a super admin checks it and approves it in the admin area, under Councils.
 *
 * Approved councils get a dashboard of the requests on their places (with the details Heroes see after
 * accepting: phone, house or landmark, who is with them), add coordinators and public contact numbers
 * (focal points, taskforce), and get unanswered requests on Telegram. Hero phone numbers are never shown.
 */
export type Council = { id: number; code: string; name: string; email: string; status: "pending" | "approved" | "rejected"; created_at: number };
export type Member = { council_id: number; phone: string; name: string; start_token: string; chat_id: string | null; created_at: number };
export type Contact = { id: number; kind: "focal" | "taskforce"; label: string; phone: string };
export const CONTACT_KINDS = ["focal", "taskforce"] as const;
export const MAX_AREAS = 60;

const token = () => crypto.randomBytes(9).toString("base64url");
const cleanName = (v: unknown, what: string, min = 2, max = 60) => {
  const s = String(v ?? "").trim().replace(/\s+/g, " ");
  if (s.length < min || s.length > max) throw new HttpError(400, `Please enter ${what} (${min} to ${max} characters).`);
  return s;
};

export type CouncilSignup = { name: string; email: string; contact: string; areas: string[] };

/** Check the sign-up form (before the SMS code is sent). */
export function parseSignup(body: Record<string, unknown>): CouncilSignup {
  const name = cleanName(body.councilName ?? body.name, "the council's name", 3, 80);
  const email = String(body.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) throw new HttpError(400, "Please enter the council's official email address.");
  const contact = cleanName(body.contact, "your name");
  const all = new Set(listAreas());
  const areas = [...new Set((Array.isArray(body.areas) ? body.areas : []).map(String))];
  if (!areas.length) throw new HttpError(400, "Please add at least one island or area the council covers.");
  if (areas.length > MAX_AREAS || areas.some((a) => !all.has(a))) throw new HttpError(400, "Please choose islands and areas from the list.");
  return { name, email, contact, areas };
}

/** Create a pending council with its first coordinator. Returns the council. */
export function createCouncil(phone: string, s: CouncilSignup): Council {
  const conn = db();
  const id = conn.transaction(() => {
    const ins = conn.prepare("INSERT INTO councils (name, email, created_at) VALUES (?, ?, ?)").run(s.name, s.email, now());
    const cid = Number(ins.lastInsertRowid);
    conn.prepare("UPDATE councils SET code = ? WHERE id = ?").run(`C-${1000 + cid}`, cid);
    const area = conn.prepare("INSERT INTO council_areas (council_id, area) VALUES (?, ?)");
    for (const a of s.areas) area.run(cid, a);
    conn.prepare("INSERT INTO council_members (council_id, phone, name, start_token, created_at) VALUES (?, ?, ?, ?, ?)").run(cid, phone, s.contact, token(), now());
    return cid;
  })();
  return getCouncil(id)!;
}

export const getCouncil = (id: number) => db().prepare("SELECT * FROM councils WHERE id = ?").get(id) as Council | undefined;
export const getCouncilByCode = (code: string) => db().prepare("SELECT * FROM councils WHERE code = ? COLLATE NOCASE").get(code.trim()) as Council | undefined;
export const councilAreas = (id: number) => (db().prepare("SELECT area FROM council_areas WHERE council_id = ? ORDER BY area").all(id) as { area: string }[]).map((r) => r.area);
export const councilMembers = (id: number) => db().prepare("SELECT * FROM council_members WHERE council_id = ? ORDER BY created_at").all(id) as Member[];
export const councilContacts = (id: number) => db().prepare("SELECT id, kind, label, phone FROM council_contacts WHERE council_id = ? ORDER BY kind, id").all(id) as Contact[];

/** The councils this phone belongs to (any status), newest first. */
export function membershipsOf(phone: string): (Member & { council: Council })[] {
  const rows = db().prepare("SELECT m.* FROM council_members m JOIN councils c ON c.id = m.council_id WHERE m.phone = ? AND c.status != 'rejected' ORDER BY c.id DESC").all(phone) as Member[];
  return rows.map((m) => ({ ...m, council: getCouncil(m.council_id)! }));
}

/** The approved council this phone coordinates, or throws (for dashboard actions). */
export function requireCouncil(phone: string | null): { council: Council; member: Member; areas: string[] } {
  if (!phone) throw new HttpError(401, "Please sign in with your phone first.");
  const m = membershipsOf(phone).find((x) => x.council.status === "approved");
  if (!m) throw new HttpError(403, "This phone is not a coordinator of an approved council.");
  return { council: m.council, member: m, areas: councilAreas(m.council.id) };
}

/** Approved councils covering a place (usually one). */
export function councilsFor(area: string): Council[] {
  return db().prepare("SELECT c.* FROM councils c JOIN council_areas a ON a.council_id = c.id WHERE a.area = ? AND c.status = 'approved'").all(area) as Council[];
}

/** Public contact numbers for a place: focal points and taskforce of the approved council(s) covering it. */
export function contactsFor(area: string): { council: string; contacts: Contact[] }[] {
  return councilsFor(area).map((c) => ({ council: c.name, contacts: councilContacts(c.id) })).filter((x) => x.contacts.length);
}

/** Linked Telegram chats of coordinators responsible for a request's place. */
export function coordinatorChats(r: Pick<RequestRow, "area">): string[] {
  return (db().prepare(
    "SELECT DISTINCT m.chat_id FROM council_members m JOIN councils c ON c.id = m.council_id JOIN council_areas a ON a.council_id = c.id WHERE a.area = ? AND c.status = 'approved' AND m.chat_id IS NOT NULL",
  ).all(r.area) as { chat_id: string }[]).map((x) => x.chat_id);
}

export function setStatus(code: string, status: "approved" | "rejected" | "pending") {
  const c = getCouncilByCode(code);
  if (!c) throw new Error(`No council with code ${code}.`);
  db().prepare("UPDATE councils SET status = ?, decided_at = ? WHERE id = ?").run(status, now(), c.id);
  return getCouncil(c.id)!;
}

export type CouncilInfo = { code: string; name: string; email: string; status: Council["status"]; createdAt: number; areas: string[]; members: { name: string; phone: string; linked: boolean }[]; contacts: Contact[] };

/** Every council for the admin area, those waiting for approval first. */
export function listCouncils(): CouncilInfo[] {
  return (db().prepare("SELECT * FROM councils ORDER BY status = 'pending' DESC, id DESC").all() as Council[]).map((c) => ({
    code: c.code, name: c.name, email: c.email, status: c.status, createdAt: c.created_at, areas: councilAreas(c.id),
    members: councilMembers(c.id).map((m) => ({ name: m.name, phone: m.phone, linked: !!m.chat_id })), contacts: councilContacts(c.id),
  }));
}

export const councilsPending = () => (db().prepare("SELECT COUNT(*) AS n FROM councils WHERE status = 'pending'").get() as { n: number }).n;

/* ------------------------------------------------------------------ dashboard edits */

export function addMember(councilId: number, body: Record<string, unknown>) {
  const name = cleanName(body.name, "the coordinator's name");
  const phone = normalizePhone(String(body.phone ?? ""));
  if (!phone) throw new HttpError(400, "Enter a 7-digit Maldivian phone number.");
  db().prepare("INSERT INTO council_members (council_id, phone, name, start_token, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(council_id, phone) DO UPDATE SET name = excluded.name")
    .run(councilId, phone, name, token(), now());
}

export function removeMember(councilId: number, phone: string, self: string) {
  if (phone === self) throw new HttpError(400, "You can't remove yourself. Ask another coordinator.");
  db().prepare("DELETE FROM council_members WHERE council_id = ? AND phone = ?").run(councilId, phone);
}

export function addContact(councilId: number, body: Record<string, unknown>) {
  const kind = String(body.kind ?? "");
  if (!(CONTACT_KINDS as readonly string[]).includes(kind)) throw new HttpError(400, "Choose focal point or taskforce.");
  const label = cleanName(body.label, "a name for this number", 2, 60);
  const phone = normalizePhone(String(body.phone ?? ""));
  if (!phone) throw new HttpError(400, "Enter a 7-digit Maldivian phone number.");
  if ((db().prepare("SELECT COUNT(*) AS n FROM council_contacts WHERE council_id = ?").get(councilId) as { n: number }).n >= 20)
    throw new HttpError(400, "A council can list up to 20 numbers.");
  db().prepare("INSERT INTO council_contacts (council_id, kind, label, phone) VALUES (?, ?, ?, ?)").run(councilId, kind, label, phone);
}

export function removeContact(councilId: number, id: number) {
  db().prepare("DELETE FROM council_contacts WHERE council_id = ? AND id = ?").run(councilId, id);
}

/** A request the council may act on: on one of its places. */
export function councilRequest(code: string, areas: string[]): RequestRow {
  const r = db().prepare("SELECT * FROM requests WHERE code = ? AND removed_at IS NULL").get(code) as RequestRow | undefined;
  if (!r || !areas.includes(r.area)) throw new HttpError(404, "Request not found.");
  return r;
}

/** Requests on the council's places from the last `days` days, newest first, with the accepting Hero's label. */
export function councilRequests(areas: string[], days = 7) {
  if (!areas.length) return [];
  const marks = areas.map(() => "?").join(",");
  return db().prepare(
    `SELECT r.*, CASE WHEN h.id IS NULL THEN NULL ELSE h.nickname || ' (' || h.area || ')' END AS hero, NULLIF(h.role, '') AS hero_role,
       (SELECT COUNT(*) FROM notifications n WHERE n.request_id = r.id) AS alerted
     FROM requests r LEFT JOIN heroes h ON h.id = r.hero_id
     WHERE r.code IS NOT NULL AND r.removed_at IS NULL AND r.area IN (${marks}) AND r.created_at > ? ORDER BY r.created_at DESC LIMIT 500`,
  ).all(...areas, now() - days * 86400_000) as (RequestRow & { hero: string | null; hero_role: string | null; alerted: number })[];
}

/** Heroes on the council's places, plus phone helpers anywhere — nicknames and help types only, never phone numbers. */
export function councilHeroes(areas: string[]) {
  const marks = areas.map(() => "?").join(",") || "''";
  return db().prepare(
    `SELECT id, nickname, area, in_person, by_phone, NULLIF(role, '') AS role, langs, chat_id IS NOT NULL AS linked
     FROM heroes WHERE chat_id IS NOT NULL AND paused_at IS NULL AND (area IN (${marks}) OR by_phone = 1) ORDER BY area, nickname`,
  ).all(...areas) as { id: number; nickname: string; area: string; in_person: number; by_phone: number; role: string | null; langs: string; linked: number }[];
}
