import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { db, getHero, getRequest, now, type HeroRow, type RequestRow } from "./db";
import { NoAnswer } from "./slow-http";
import { sendSms } from "./sms";
import { sendMessage } from "./telegram";
import { escapeHtml as e, HttpError } from "./util";

/*
 * Live chat between the person who asked for help (on the web, through the link we text them) and the Hero
 * who accepted (in Telegram, by simply replying to the bot). An admin can also start the chat, before or after a
 * Hero accepts; from then on all of them are in the same chat. Messages are stored, and pushed to open browsers
 * through an in-process event bus: the app runs as one Node process, so no broker is needed.
 */

export type Sender = "requester" | "hero" | "admin" | "system";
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

/** Does the requester have their chat page open? (Each open page holds one live stream.) */
export const requesterOnline = (requestId: number) => bus.listenerCount(topic(requestId)) > 0;

/** The request a Hero is helping on right now (their messages in Telegram go there). */
export function activeRequestFor(heroId: number): RequestRow | undefined {
  return db().prepare("SELECT * FROM requests WHERE hero_id = ? AND status = 'accepted' ORDER BY accepted_at DESC LIMIT 1").get(heroId) as
    | RequestRow
    | undefined;
}

/** May people write in this chat? Once a Hero accepts or an admin starts it, until the request is finished. */
export const chatIsOpen = (r: RequestRow) => r.status === "accepted" || (r.status === "open" && r.admin_chat_at != null);

/** What the requester's chat page shows. */
export function chatData(r: RequestRow) {
  const hero = r.hero_id ? getHero(r.hero_id) : undefined;
  return {
    request: { code: r.code, text: r.text, area: r.area, category: r.category, status: r.status, createdAt: r.created_at },
    hero: hero ? { nickname: hero.nickname, area: hero.area } : null,
    team: r.admin_chat_at != null,
    open: chatIsOpen(r),
    messages: listMessages(r.id),
  };
}

const SMS_GAP_MS = 2 * 60_000;

/** Text the requester their chat link, on an admin's behalf. Throws if the SMS wasn't sent; returns a note if we can't tell. */
async function textChatLink(r: RequestRow): Promise<string | undefined> {
  const at = now();
  // claimed before sending, so two admins (or a double click) can't text the same person twice
  const claim = db()
    .prepare("UPDATE requests SET chat_sms_at = ? WHERE id = ? AND status IN ('open', 'accepted') AND (chat_sms_at IS NULL OR chat_sms_at <= ?)")
    .run(at, r.id, at - SMS_GAP_MS);
  if (!claim.changes) throw new HttpError(429, "They were texted less than 2 minutes ago. Please wait before texting again.");
  try {
    await sendSms(r.phone, `IslandHero: our team wants to help with your request ${r.code}. Join the chat: ${chatLink(chatToken(r))}`);
  } catch (err) {
    if (err instanceof NoAnswer) {
      console.warn(`[chat sms unsure] ${r.code}`, err.message);
      return "The SMS service didn’t confirm, so they may not get the link. If they don’t join, call them.";
    }
    db().prepare("UPDATE requests SET chat_sms_at = ? WHERE id = ? AND chat_sms_at = ?").run(r.chat_sms_at, r.id, at);
    console.error(`[chat sms failed] ${r.code}`, err);
    throw new HttpError(502, "The SMS could not be sent, so they were not told. Try again, or call them.");
  }
}

const finished = () => new HttpError(409, "This request is finished. Move it back to Waiting or In progress to chat.");

/** An admin writes to the requester. The first message starts the chat and texts the requester the link. */
export async function adminMessage(requestId: number, input: string): Promise<string | undefined> {
  let note: string | undefined;
  const body = input.trim();
  if (!body) throw new HttpError(400, "Type a message first.");
  if (body.length > 1000) throw new HttpError(400, "Please keep messages under 1000 characters.");
  const r = getRequest(requestId);
  if (!r) throw new HttpError(404, "Request not found.");
  if (r.status !== "open" && r.status !== "accepted") throw finished();
  if (r.admin_chat_at == null) {
    note = await textChatLink(r);
    const first = db().prepare("UPDATE requests SET admin_chat_at = ? WHERE id = ? AND admin_chat_at IS NULL").run(now(), r.id);
    if (first.changes) addMessage(r.id, "system", "The IslandHero team joined the chat.");
  }
  addMessage(r.id, "admin", body);
  await relayToHero(getRequest(r.id)!, body, "admin").catch((err) => console.warn("relay to hero failed", err));
  return note;
}

/** Text the link again to someone who hasn't joined. */
export async function resendChatLink(requestId: number): Promise<string | undefined> {
  const r = getRequest(requestId);
  if (!r) throw new HttpError(404, "Request not found.");
  if (r.status !== "open" && r.status !== "accepted") throw finished();
  if (r.admin_chat_at == null) throw new HttpError(409, "Start the chat first.");
  return textChatLink(r);
}

/** A message typed on the web, by the requester or an admin, goes to the Hero's Telegram. */
export async function relayToHero(r: RequestRow, body: string, from: "requester" | "admin" = "requester") {
  const hero = r.hero_id ? (getHero(r.hero_id) as HeroRow | undefined) : undefined;
  if (!hero?.chat_id) return;
  const first = from === "requester" && (db().prepare("SELECT COUNT(*) AS n FROM messages WHERE request_id = ? AND sender = 'requester'").get(r.id) as { n: number }).n <= 1;
  await sendMessage(
    hero.chat_id,
    `💬 <b>${e(r.code)}</b> · ${from === "admin" ? "the IslandHero team" : "the person you are helping"}\n\n${e(body)}` + (first ? `\n\n<i>Reply in this chat to answer them.</i>` : ""),
  );
}
