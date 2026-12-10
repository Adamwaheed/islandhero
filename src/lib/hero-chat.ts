import { db, getHero, now, type HeroRow } from "./db";
import { isRealChat, sendMessage, telegramIsSimulated } from "./telegram";
import { escapeHtml as e, HttpError } from "./util";

/*
 * The team's own chat with each Hero: admins write on the website, the Hero reads and answers in Telegram.
 * Separate from the chat about a request (chat.ts). A Hero who is helping someone right now is already talking to
 * that person by typing to the bot, so they answer the team by replying to the team's message.
 */
export type TeamMessage = { id: number; sender: "admin" | "hero"; body: string; createdAt: number };

export type AdminHero = {
  id: number; nickname: string; area: string; phone: string; createdAt: number;
  linked: boolean; paused: boolean; removed: boolean; left: boolean; helping: { id: number; code: string } | null; helped: number; unread: number; lastMessageAt: number | null;
};

const SELECT = `
SELECT h.id, h.nickname, h.area, h.phone, h.created_at AS createdAt, h.chat_id AS chatId, h.paused_at IS NOT NULL AS paused, h.removed_at IS NOT NULL AS removed, h.left_at IS NOT NULL AS "left",
       (SELECT r.id || ':' || r.code FROM requests r WHERE r.hero_id = h.id AND r.status = 'accepted' ORDER BY r.accepted_at DESC LIMIT 1) AS helping,
       (SELECT COUNT(*) FROM requests r WHERE r.hero_id = h.id AND r.status = 'done') AS helped,
       (SELECT COUNT(*) FROM hero_messages m WHERE m.hero_id = h.id AND m.sender = 'hero' AND m.id > h.team_read_id) AS unread,
       (SELECT MAX(m.created_at) FROM hero_messages m WHERE m.hero_id = h.id) AS lastMessageAt
FROM heroes h`;
type Row = Omit<AdminHero, "linked" | "helping" | "paused" | "removed" | "left"> & { paused: number; removed: number; left: number } & { chatId: string | null; helping: string | null };

const reachable = (chatId: string | null) => !!chatId && (telegramIsSimulated() || isRealChat(chatId));
const shape = ({ chatId, helping, ...h }: Row): AdminHero => {
  const [id, code] = helping?.split(":") ?? [];
  return { ...h, paused: !!h.paused, removed: !!h.removed, left: !!h.left, linked: reachable(chatId), helping: id ? { id: Number(id), code } : null };
};

/** Every Hero: unread replies first, then the most recent chats, then the newest to join. */
export function adminHeroes(): AdminHero[] {
  return (db().prepare(`${SELECT} ORDER BY unread > 0 DESC, lastMessageAt IS NULL, lastMessageAt DESC, h.id DESC`).all() as Row[]).map(shape);
}

export function adminHero(id: number): AdminHero | undefined {
  const row = db().prepare(`${SELECT} WHERE h.id = ?`).get(id) as Row | undefined;
  return row && shape(row);
}

/** How many Heroes have written something no admin has opened yet. */
export const heroesUnread = () =>
  (db().prepare("SELECT COUNT(DISTINCT m.hero_id) AS n FROM hero_messages m JOIN heroes h ON h.id = m.hero_id WHERE m.sender = 'hero' AND m.id > h.team_read_id AND h.removed_at IS NULL").get() as { n: number }).n;

export const teamMessages = (heroId: number) =>
  db().prepare("SELECT id, sender, body, created_at AS createdAt FROM hero_messages WHERE hero_id = ? ORDER BY id").all(heroId) as TeamMessage[];

/** An admin has this chat on screen, up to this message. */
export const markRead = (heroId: number, upTo: number) =>
  db().prepare("UPDATE heroes SET team_read_id = MAX(team_read_id, ?) WHERE id = ?").run(upTo, heroId);

const add = (heroId: number, sender: TeamMessage["sender"], body: string, tgId: number | null, admin: string | null) =>
  db().prepare("INSERT INTO hero_messages (hero_id, sender, body, tg_message_id, admin_phone, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(heroId, sender, body, tgId, admin, now());

/** Admin → Hero's Telegram. Saved only once Telegram has taken it, so what the admin sees was really sent. */
export async function messageHero(heroId: number, input: string, admin: string): Promise<void> {
  const body = input.trim();
  if (!body) throw new HttpError(400, "Type a message first.");
  if (body.length > 1000) throw new HttpError(400, "Please keep messages under 1000 characters.");
  const hero = getHero(heroId);
  const info = adminHero(heroId);
  if (!hero || !info) throw new HttpError(404, "Hero not found.");
  if (!info.linked) throw new HttpError(409, `${hero.nickname} hasn’t connected Telegram, so we can’t message them. Try calling.`);
  const hint = info.helping ? "\n\n<i>To answer us, reply to this message: hold it and tap Reply. Anything else you type goes to the person you are helping.</i>" : "";
  let tgId: number;
  try {
    tgId = await sendMessage(hero.chat_id!, `<b>IslandHero team</b>\n\n${e(body)}${hint}`);
  } catch (err) {
    console.warn(`message to hero ${heroId} failed`, err);
    throw new HttpError(502, `Telegram could not deliver it. ${hero.nickname} may have blocked the bot.`);
  }
  add(heroId, "admin", body, tgId, admin);
}

/** Is this Telegram message one the team sent to this Hero? */
export const isFromTeam = (heroId: number, tgMessageId: number) =>
  !!db().prepare("SELECT 1 FROM hero_messages WHERE hero_id = ? AND tg_message_id = ? AND sender = 'admin'").get(heroId, tgMessageId);

/** Hero's Telegram → the team. Confirms the first message of a conversation, then stays quiet. */
export async function heroToTeam(hero: HeroRow, text: string): Promise<void> {
  const recent = db().prepare("SELECT 1 FROM hero_messages WHERE hero_id = ? AND created_at > ?").get(hero.id, now() - 60 * 60_000);
  add(hero.id, "hero", text.slice(0, 1000), null, null);
  if (!recent) await sendMessage(hero.chat_id!, "Thanks, the IslandHero team has your message. If it is an emergency, call 102 (ambulance), 118 (fire) or 119 (police).");
}
