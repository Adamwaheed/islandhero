import { db } from "./db";
import { sessionPhone } from "./session";
import { HttpError, normalizePhone } from "./util";

/** Admins are the phone numbers in ADMIN_PHONES (comma separated). They sign in with the usual SMS code. */
export function adminPhones(): Set<string> {
  return new Set(
    String(process.env.ADMIN_PHONES || "")
      .split(",")
      .map((p) => normalizePhone(p.trim()))
      .filter((p): p is string => !!p),
  );
}

export async function adminPhone(): Promise<string | null> {
  const phone = await sessionPhone();
  return phone && adminPhones().has(phone) ? phone : null;
}

export async function requireAdmin(): Promise<string> {
  const phone = await sessionPhone();
  if (!phone) throw new HttpError(401, "Please sign in first.");
  if (!adminPhones().has(phone)) throw new HttpError(403, "This number is not an IslandHero admin.");
  return phone;
}

export type AdminRequest = {
  id: number; code: string; text: string; category: string; area: string; phone: string; status: string;
  heroId: number | null; hero: string | null; heroArea: string | null; heroPhone: string | null;
  createdAt: number; acceptedAt: number | null; doneAt: number | null; archivedAt: number | null;
  alerted: number; declined: number; messages: number; lastMessageAt: number | null;
};

const SELECT = `
SELECT r.id, r.code, r.text, r.category, r.area, r.phone, r.status,
       h.id AS heroId, h.nickname AS hero, h.area AS heroArea, h.phone AS heroPhone,
       r.created_at AS createdAt, r.accepted_at AS acceptedAt, r.done_at AS doneAt, r.archived_at AS archivedAt,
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
