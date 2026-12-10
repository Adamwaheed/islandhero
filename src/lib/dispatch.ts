import { adminRequest } from "./admin";
import { alertAreas } from "./areas";
import { sendAlert, STORY, TALK } from "./bot";
import { listMessages, requesterOnline } from "./chat";
import { db, getHero, getRequest, now, type HeroRow, type RequestRow } from "./db";
import { isRealChat, telegramIsSimulated } from "./telegram";
import { HttpError } from "./util";

/*
 * Finding a Hero for a request that nobody has accepted: an admin alerts Heroes again, singly or one after another.
 * The one-by-one round lives in the database (relay_* columns), so a restart or deploy doesn't lose it.
 */
const RELAY_GAP_MS = 2 * 60_000;
const AGAIN_MS = 60_000;
const ACTIVE_MS = 25_000; // a Hero's open page checks in every 8 s

export type HeroAlertInfo = {
  id: number; nickname: string; area: string; nearby: boolean; busy: boolean; declined: boolean; viewing: boolean; byPhone: boolean;
  sentAt: number | null; seenAt: number | null;
};

/** Heroes we can reach for this request: its own island first, then the rest of the atoll. */
export function heroesFor(r: RequestRow): HeroAlertInfo[] {
  const rows = db()
    .prepare(
      `SELECT h.id, h.nickname, h.area, h.chat_id AS chatId, h.area NOT IN (SELECT value FROM json_each(@here)) AS nearby,
         EXISTS (SELECT 1 FROM requests x WHERE x.hero_id = h.id AND x.status = 'accepted') AS busy,
         EXISTS (SELECT 1 FROM declines d WHERE d.request_id = @id AND d.hero_id = h.id) AS declined,
         h.by_phone AS byPhone, n.sent_at AS sentAt, n.seen_at AS seenAt, COALESCE(n.active_at, 0) > @active AS viewing
       FROM heroes h JOIN areas a ON a.name = h.area
       LEFT JOIN notifications n ON n.request_id = @id AND n.hero_id = h.id
       WHERE h.chat_id IS NOT NULL AND h.paused_at IS NULL AND h.phone != @phone
         AND (h.area IN (SELECT value FROM json_each(@here)) OR (h.by_phone = 1 AND @phoneOnly = 1) OR (a.atoll != '' AND a.atoll = (SELECT atoll FROM areas WHERE name = @area)))
       ORDER BY nearby, h.id`,
    )
    .all({ id: r.id, area: r.area, here: JSON.stringify(alertAreas(r.area)), phoneOnly: r.storm === 1 || r.category === TALK || r.category === STORY ? 1 : 0, phone: r.phone, active: now() - ACTIVE_MS }) as (Omit<HeroAlertInfo, "nearby" | "busy" | "declined" | "viewing" | "byPhone"> & { chatId: string; nearby: number; busy: number; declined: number; viewing: number; byPhone: number })[];
  return rows
    .filter((h) => telegramIsSimulated() || isRealChat(h.chatId))
    .map(({ chatId: _, ...h }) => ({ ...h, nearby: !!h.nearby, busy: !!h.busy, declined: !!h.declined, viewing: !!h.viewing, byPhone: !!h.byPhone }));
}

/** Everything the admin's page about one request shows. */
export function adminDetail(id: number) {
  const r = getRequest(id);
  return { request: adminRequest(id), messages: listMessages(id), heroes: r?.status === "open" ? heroesFor(r) : [], requesterOnline: requesterOnline(id) };
}

function openRequest(id: number): RequestRow {
  const r = getRequest(id);
  if (!r) throw new HttpError(404, "Request not found.");
  if (r.status !== "open") throw new HttpError(409, "This request is not waiting for a Hero any more.");
  return r;
}

const sending = new Set<string>();

/** Alert one Hero (again). */
export async function alertHero(requestId: number, heroId: number): Promise<void> {
  const r = openRequest(requestId);
  const h = heroesFor(r).find((x) => x.id === heroId);
  if (!h) throw new HttpError(404, "That Hero can't be reached for this request.");
  const key = `${requestId}:${heroId}`;
  if (sending.has(key) || (h.sentAt && now() - h.sentAt < AGAIN_MS)) throw new HttpError(429, `${h.nickname} was alerted less than a minute ago.`);
  sending.add(key);
  try {
    await sendAlert(r, getHero(heroId) as HeroRow);
  } catch (err) {
    console.warn(`alert to hero ${heroId} failed`, err);
    throw new HttpError(502, `Telegram could not deliver it. ${h.nickname} may have blocked the bot.`);
  } finally {
    sending.delete(key);
  }
}

/** Who the one-by-one round asks next: free, hasn't said no, and not asked yet in this round. */
const nextInRound = (r: RequestRow) =>
  heroesFor(r).filter((h) => (r.storm !== 1 || h.byPhone) && !h.busy && !h.declined && (h.sentAt == null || h.sentAt < (r.relay_started_at ?? 0)));

export async function startRelay(requestId: number): Promise<void> {
  const r = openRequest(requestId);
  if (r.relay_next_at != null) throw new HttpError(409, "Heroes are already being asked one by one.");
  const at = now();
  if (!nextInRound({ ...r, relay_started_at: at }).length) throw new HttpError(409, "There is no free Hero left to ask here.");
  db().prepare("UPDATE requests SET relay_started_at = ?, relay_next_at = ? WHERE id = ?").run(at, at, requestId);
  await step(requestId);
}

export function stopRelay(requestId: number): void {
  db().prepare("UPDATE requests SET relay_next_at = NULL WHERE id = ?").run(requestId);
}

/** Ask the next Hero, if it is time. */
async function step(requestId: number): Promise<void> {
  // claimed first, so overlapping ticks never ask two Heroes at once
  const claim = db()
    .prepare("UPDATE requests SET relay_next_at = ? WHERE id = ? AND status = 'open' AND relay_next_at <= ?")
    .run(now() + RELAY_GAP_MS, requestId, now());
  if (!claim.changes) return;
  for (const h of nextInRound(getRequest(requestId)!)) {
    const r = getRequest(requestId)!;
    if (r.status !== "open" || r.relay_next_at == null) return; // accepted or stopped meanwhile
    try {
      await sendAlert(r, getHero(h.id) as HeroRow);
      return;
    } catch (err) {
      console.warn(`one by one: alert to hero ${h.id} failed, trying the next`, err);
    }
  }
  stopRelay(requestId); // everyone has been asked
}

const g = globalThis as unknown as { __eheeRelays?: ReturnType<typeof setInterval> };

/** Runs for as long as the server does. */
export function startRelays() {
  g.__eheeRelays ??= setInterval(() => {
    try {
      const due = db().prepare("SELECT id FROM requests WHERE status = 'open' AND relay_next_at <= ?").all(now()) as { id: number }[];
      for (const { id } of due) step(id).catch((err) => console.error("[one by one]", err));
    } catch (err) {
      console.error("[one by one]", err);
    }
  }, 10_000);
}

/* ------------------------------------------------------------------ the Hero's page */

export type HeroAlert = { requestId: number; heroId: number; hero: HeroRow; request: RequestRow };

export function alertByToken(token: string): HeroAlert | undefined {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return undefined;
  const n = db().prepare("SELECT request_id, hero_id FROM notifications WHERE token = ?").get(token) as { request_id: number; hero_id: number } | undefined;
  const hero = n && getHero(n.hero_id), request = n && getRequest(n.request_id);
  return hero && request && !request.removed_at ? { requestId: request.id, heroId: hero.id, hero, request } : undefined;
}

/** What the Hero's page shows. Never the phone number: that goes to Telegram once they accept. */
export function alertState(a: HeroAlert) {
  const { request: r } = a;
  const declined = !!db().prepare("SELECT 1 FROM declines WHERE request_id = ? AND hero_id = ?").get(a.requestId, a.heroId);
  return { code: r.code, text: r.text, category: r.category, area: r.area, createdAt: r.created_at, status: r.status, mine: r.hero_id === a.heroId, declined, urgency: r.urgency, needs: r.needs };
}

export function markViewing(token: string): void {
  db().prepare("UPDATE notifications SET seen_at = COALESCE(seen_at, ?), active_at = ? WHERE token = ?").run(now(), now(), token);
}
