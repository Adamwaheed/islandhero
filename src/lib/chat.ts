import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { db, getHero, getRequest, now, type HeroRow, type RequestRow } from "./db";
import { sendMessage } from "./telegram";
import { escapeHtml as e } from "./util";

/*
 * Live chat between the person who asked for help (on the web, through the link we text them) and the Hero
 * who accepted (in Telegram, by simply replying to the bot). Messages are stored, and pushed to open browsers
 * through an in-process event bus: the app runs as one Node process, so no broker is needed.
 */

export type Sender = "requester" | "hero" | "system";
export type ChatMessage = { id: number; sender: Sender; body: string; createdAt: number };

const g = globalThis as unknown as { __eheeBus?: EventEmitter };
export const bus = (g.__eheeBus ??= Object.assign(new EventEmitter(), {}).setMaxListeners(500));
const topic = (requestId: number) => `r:${requestId}`;

export function chatToken(r: RequestRow): string {
  if (r.chat_token) return r.chat_token;
  const t = crypto.randomBytes(16).toString("base64url");
  db().prepare("UPDATE requests SET chat_token = ? WHERE id = ? AND chat_token IS NULL").run(t, r.id);
  return getRequest(r.id)!.chat_token!;
}

export const chatLink = (token: string) => `${(process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "")}/c/${token}`;

export function requestByToken(token: string): RequestRow | undefined {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return undefined;
  return db().prepare("SELECT * FROM requests WHERE chat_token = ?").get(token) as RequestRow | undefined;
}

export function listMessages(requestId: number): ChatMessage[] {
  return db()
    .prepare("SELECT id, sender, body, created_at AS createdAt FROM messages WHERE request_id = ? ORDER BY id")
    .all(requestId) as ChatMessage[];
}

export function addMessage(requestId: number, sender: Sender, body: string): ChatMessage {
  const at = now();
  const r = db().prepare("INSERT INTO messages (request_id, sender, body, created_at) VALUES (?, ?, ?, ?)").run(requestId, sender, body, at);
  const m: ChatMessage = { id: Number(r.lastInsertRowid), sender, body, createdAt: at };
  bus.emit(topic(requestId), m);
  bus.emit("any", { requestId, ...m });
  return m;
}

export function subscribe(requestId: number, fn: (m: ChatMessage) => void) {
  bus.on(topic(requestId), fn);
  return () => bus.off(topic(requestId), fn);
}

/** The request a Hero is helping on right now (their messages in Telegram go there). */
export function activeRequestFor(heroId: number): RequestRow | undefined {
  return db().prepare("SELECT * FROM requests WHERE hero_id = ? AND status = 'accepted' ORDER BY accepted_at DESC LIMIT 1").get(heroId) as
    | RequestRow
    | undefined;
}

/** A message typed on the web goes to the Hero's Telegram. */
export async function relayToHero(r: RequestRow, body: string) {
  const hero = r.hero_id ? (getHero(r.hero_id) as HeroRow | undefined) : undefined;
  if (!hero?.chat_id) return;
  const first = (db().prepare("SELECT COUNT(*) AS n FROM messages WHERE request_id = ? AND sender = 'requester'").get(r.id) as { n: number }).n <= 1;
  await sendMessage(
    hero.chat_id,
    `💬 <b>${e(r.code)}</b> · the person you are helping\n\n${e(body)}` + (first ? `\n\n<i>Reply in this chat to answer them.</i>` : ""),
  );
}
