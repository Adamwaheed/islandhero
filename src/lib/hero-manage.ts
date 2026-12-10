import { db, getHero, listAreas, now } from "./db";
import { HttpError } from "./util";

/** What admins can change about a Hero. */

function hero(id: number) {
  const h = getHero(id);
  if (!h) throw new HttpError(404, "Hero not found.");
  return h;
}

export function editHero(id: number, nicknameInput: string, area: string): void {
  const h = hero(id);
  const nickname = nicknameInput.trim().replace(/\s+/g, " ");
  if (nickname.length < 2 || nickname.length > 24) throw new HttpError(400, "The name should be 2 to 24 characters.");
  if (area !== h.area && !listAreas().includes(area)) throw new HttpError(400, "Please choose an island or area from the list.");
  db().prepare("UPDATE heroes SET nickname = ?, area = ? WHERE id = ?").run(nickname, area, id);
}

/** No alerts for a while. They can still be messaged, and can finish what they are helping with. */
export function pauseHero(id: number, on: boolean): void {
  hero(id);
  db().prepare("UPDATE heroes SET paused_at = ? WHERE id = ?").run(on ? now() : null, id);
}

/**
 * Out: no alerts, no messages, off the public graph, and the number can't join again (or start the bot) until put back.
 * The row stays, because past requests name them. Someone who joined twice goes out with every entry.
 */
export function removeHero(id: number): void {
  const h = hero(id);
  const busy = db().prepare("SELECT r.code FROM requests r JOIN heroes x ON x.id = r.hero_id WHERE x.phone = ? AND r.status = 'accepted'").get(h.phone) as { code: string } | undefined;
  if (busy) throw new HttpError(409, `${h.nickname} is helping on ${busy.code}. Finish or reopen that request first.`);
  db().prepare("UPDATE heroes SET removed_at = ?, removed_chat_id = COALESCE(chat_id, removed_chat_id), chat_id = NULL WHERE phone = ? AND removed_at IS NULL").run(now(), h.phone);
}

export function restoreHero(id: number): void {
  const h = hero(id);
  db().transaction(() => {
    db().prepare("UPDATE heroes SET removed_at = NULL, left_at = NULL WHERE phone = ?").run(h.phone);
    // give back their Telegram, unless that account has joined as someone else meanwhile
    db().prepare("UPDATE heroes SET chat_id = removed_chat_id, removed_chat_id = NULL WHERE phone = ? AND chat_id IS NULL AND removed_chat_id IS NOT NULL AND removed_chat_id NOT IN (SELECT chat_id FROM heroes WHERE chat_id IS NOT NULL)").run(h.phone);
  })();
}

/** Why a Hero can't leave right now, or null when they can. */
export function leaveBlocker(id: number): string | null {
  const h = hero(id);
  const busy = db().prepare("SELECT r.code FROM requests r JOIN heroes x ON x.id = r.hero_id WHERE x.phone = ? AND r.status = 'accepted'").get(h.phone) as { code: string } | undefined;
  return busy ? busy.code : null;
}

/**
 * A Hero takes themselves out (/stop in the bot). Same as an admin removal (no alerts, no messages, off the map),
 * except that left_at marks it as their own choice, so the number may join again later on the website.
 */
export function leaveHero(id: number): void {
  const h = hero(id);
  db().prepare("UPDATE heroes SET removed_at = ?, left_at = ?, removed_chat_id = COALESCE(chat_id, removed_chat_id), chat_id = NULL WHERE phone = ? AND removed_at IS NULL").run(now(), now(), h.phone);
}
