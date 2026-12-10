import crypto from "node:crypto";
import { forgetAdmin, invitePending, telegramOf } from "./admin-telegram";
import { db, now } from "./db";
import { sessionId } from "./session";
import { NOTE_MAX, type Outcome, outcomesFor } from "./outcomes";
import { HttpError, normalizePhone } from "./util";

/*
 * Two roles. Everyone signs in with the usual SMS code.
 *  admin        runs the board, the Heroes and all the chats.
 *  super admin  also manages who is an admin, texts everyone (it costs money) and deletes requests for good.
 */
export type Role = "super" | "admin";

/** The phone numbers in ADMIN_PHONES (comma separated): super admins who can't be changed in the admin area, so there is always one. */
export function fixedPhones(): Set<string> {
  return new Set(
    String(process.env.ADMIN_PHONES || "")
      .split(",")
      .map((p) => normalizePhone(p.trim()))
      .filter((p): p is string => !!p),
  );
}

export const isSuper = (phone: string) => fixedPhones().has(phone) || !!db().prepare("SELECT 1 FROM admins WHERE phone = ? AND role = 'super'").get(phone);

/** Either role. Checked on every call, so removing or changing someone takes effect at once. */
export function isAdmin(phone: string): boolean {
  return isSuper(phone) || !!db().prepare("SELECT 1 FROM admins WHERE phone = ?").get(phone);
}

/** `phone` is "tg:…" for someone abroad who signs in with Telegram. `invited`: they have an invite they haven't used. */
export type Admin = { phone: string; name: string; role: Role; fixed: boolean; createdAt: number | null; telegram: string | null; invited: boolean };

export function listAdmins(): Admin[] {
  const fixed = fixedPhones();
  const added = db().prepare("SELECT phone, name, role, created_at AS createdAt FROM admins ORDER BY role DESC, created_at").all() as Omit<Admin, "fixed" | "telegram" | "invited">[];
  const list = [
    ...[...fixed].map((phone) => ({ phone, name: added.find((a) => a.phone === phone)?.name ?? "", role: "super" as const, fixed: true, createdAt: null })),
    ...added.filter((a) => !fixed.has(a.phone)).map((a) => ({ ...a, fixed: false })),
  ];
  return list.map((a) => {
    const t = telegramOf(a.phone);
    return { ...a, telegram: t && (t.tgName || "connected"), invited: !t && invitePending(a.phone) };
  });
}

/** Someone abroad: no phone we can text, so they get an id of their own and an invite link. Always a plain admin at first. */
export function addAdminAbroad(nameInput: string, by: string): string {
  const name = nameInput.trim().slice(0, 60);
  if (!name) throw new HttpError(400, "Enter a name.");
  const id = `tg:${crypto.randomBytes(8).toString("hex")}`;
  db().prepare("INSERT INTO admins (phone, name, role, added_by, created_at) VALUES (?, ?, 'admin', ?, ?)").run(id, name, by, now());
  return id;
}

const checkRole = (role: unknown): Role => {
  if (role !== "super" && role !== "admin") throw new HttpError(400, "Choose a role.");
  return role;
};

export function addAdmin(phoneInput: string, nameInput: string, roleInput: unknown, by: string): string {
  const phone = normalizePhone(phoneInput);
  // they sign in by SMS, so it has to be a mobile
  if (!phone || !/^\+960[79]/.test(phone)) throw new HttpError(400, "Enter a 7-digit Maldivian mobile number starting with 7 or 9.");
  const name = nameInput.trim().slice(0, 60);
  if (!name) throw new HttpError(400, "Enter a name.");
  const role = checkRole(roleInput);
  if (isAdmin(phone)) throw new HttpError(409, "That number is already an admin.");
  db().prepare("INSERT INTO admins (phone, name, role, added_by, created_at) VALUES (?, ?, ?, ?, ?)").run(phone, name, role, by, now());
  return phone;
}

/** The person being changed. Never yourself, so nobody locks themselves out by accident. */
export function changeable(phoneInput: string, by: string): string {
  const phone = phoneInput.startsWith("tg:") ? phoneInput : normalizePhone(phoneInput);
  if (phone && fixedPhones().has(phone)) throw new HttpError(403, "This super admin is set in the server’s settings and can’t be changed here.");
  if (phone === by) throw new HttpError(403, "You can’t change yourself. Ask another super admin.");
  if (!phone || !isAdmin(phone)) throw new HttpError(404, "That number is not an admin.");
  return phone;
}

export function setRole(phoneInput: string, roleInput: unknown, by: string): string {
  const phone = changeable(phoneInput, by), role = checkRole(roleInput);
  db().prepare("UPDATE admins SET role = ? WHERE phone = ?").run(role, phone);
  return phone;
}

export function removeAdmin(phoneInput: string, by: string): string {
  const phone = changeable(phoneInput, by);
  db().prepare("DELETE FROM admins WHERE phone = ?").run(phone);
  forgetAdmin(phone);
  return phone;
}

export async function adminPhone(): Promise<string | null> {
  const phone = await sessionId();
  return phone && isAdmin(phone) ? phone : null;
}

export async function requireAdmin(): Promise<string> {
  const phone = await sessionId();
  if (!phone) throw new HttpError(401, "Please sign in first.");
  if (!isAdmin(phone)) throw new HttpError(403, "This number is not an IslandHero admin.");
  return phone;
}

export async function requireSuper(): Promise<string> {
  const phone = await requireAdmin();
  if (!isSuper(phone)) throw new HttpError(403, "Only a super admin can do that.");
  return phone;
}

export type AdminRequest = {
  id: number; code: string; text: string; category: string; area: string; phone: string; status: string;
  heroId: number | null; hero: string | null; heroArea: string | null; heroPhone: string | null;
  createdAt: number; acceptedAt: number | null; doneAt: number | null; archivedAt: number | null;
  alerted: number; declined: number; messages: number; lastMessageAt: number | null;
  removedAt: number | null; outcome: string | null; outcomeNote: string | null; relayStartedAt: number | null; relayNextAt: number | null; viewing: number;
  urgency: string | null; needs: string; place: string; storm: number; escalatedAt: number | null; mergedInto: string | null;
  adminChatAt: number | null; chatSmsAt: number | null; lastSender: string | null;
};

const SELECT = `
SELECT r.id, r.code, r.text, r.category, r.area, r.phone, r.status,
       h.id AS heroId, h.nickname AS hero, h.area AS heroArea, h.phone AS heroPhone,
       r.created_at AS createdAt, r.accepted_at AS acceptedAt, r.done_at AS doneAt, r.archived_at AS archivedAt,
       r.removed_at AS removedAt, r.outcome, r.outcome_note AS outcomeNote, r.urgency, r.needs, r.place, r.storm, r.escalated_at AS escalatedAt, r.merged_into AS mergedInto, r.relay_started_at AS relayStartedAt, r.relay_next_at AS relayNextAt,
       (SELECT COUNT(*) FROM notifications n WHERE n.request_id = r.id AND n.active_at > (CAST(strftime('%s', 'now') AS INTEGER) - 25) * 1000) AS viewing,
       r.admin_chat_at AS adminChatAt, r.chat_sms_at AS chatSmsAt,
       (SELECT sender FROM messages m WHERE m.request_id = r.id AND m.sender != 'system' ORDER BY m.id DESC LIMIT 1) AS lastSender,
       (SELECT COUNT(*) FROM notifications n WHERE n.request_id = r.id) AS alerted,
       (SELECT COUNT(*) FROM declines d WHERE d.request_id = r.id) AS declined,
       (SELECT COUNT(*) FROM messages m WHERE m.request_id = r.id AND m.sender != 'system') AS messages,
       (SELECT MAX(created_at) FROM messages m WHERE m.request_id = r.id) AS lastMessageAt
FROM requests r LEFT JOIN heroes h ON h.id = r.hero_id`;

export function adminRequests(): AdminRequest[] {
  return db().prepare(`${SELECT} WHERE r.code IS NOT NULL ORDER BY r.created_at DESC LIMIT 1000`).all() as AdminRequest[];
}

export function adminRequest(id: number): AdminRequest | undefined {
  return db().prepare(`${SELECT} WHERE r.id = ?`).get(id) as AdminRequest | undefined;
}

/**
 * Take finished requests off the board (or put them back). Only Done or Closed requests can be archived;
 * nothing is deleted, so the history, the chat and the numbers stay available under "Show archived".
 */
export function setArchived(ids: number[], archived: boolean): number {
  if (!ids.length) return 0;
  const q = ids.map(() => "?").join(",");
  return archived
    ? db().prepare(`UPDATE requests SET archived_at = ? WHERE id IN (${q}) AND status IN ('done', 'cancelled') AND archived_at IS NULL`).run(Date.now(), ...ids).changes
    : db().prepare(`UPDATE requests SET archived_at = NULL WHERE id IN (${q})`).run(...ids).changes;
}

export const finishedIds = (status: "done" | "cancelled") =>
  (db().prepare("SELECT id FROM requests WHERE status = ? AND archived_at IS NULL").all(status) as { id: number }[]).map((r) => r.id);

/** What the public will read about how a request ended. Throws if it can't be published. */
export function checkOutcome(r: AdminRequest, status: string, outcome: unknown, noteInput: unknown): { outcome: Outcome; note: string | null } {
  if (!outcomesFor(status, !!r.heroId).includes(outcome as Outcome)) throw new HttpError(400, "Choose how it was resolved.");
  const note = String(noteInput ?? "").trim();
  if (note.length > NOTE_MAX) throw new HttpError(400, `Please keep it under ${NOTE_MAX} characters.`);
  if (/(?<!\d)(?:\+?960[\s-]?)?[3679]\d{2}[\s-]?\d{4}(?!\d)/.test(note)) throw new HttpError(400, "That looks like a phone number. Everyone can see this, so please take it out.");
  return { outcome: outcome as Outcome, note: note || null };
}

export function saveOutcome(id: number, o: { outcome: Outcome; note: string | null }): void {
  db().prepare("UPDATE requests SET outcome = ?, outcome_note = ? WHERE id = ? AND status IN ('done', 'cancelled')").run(o.outcome, o.note, id);
}
