import crypto from "node:crypto";
import { isAdmin, isSuper } from "./admin";
import { adminName } from "./admin-name";
import { db, now, type RequestRow } from "./db";
import { botUsername, isRealChat, sendMessage, telegramIsSimulated, type Keyboard } from "./telegram";
import { escapeHtml as e, HttpError } from "./util";

/*
 * Admins and Telegram. Two uses:
 *  - signing in without SMS, for admins abroad, whom our SMS can't reach. Having the connected Telegram account takes
 *    the place of having the phone;
 *  - an alert for every new request.
 *
 * Sign-in goes from the bot to the browser (the bot sends a link), never the other way round: if the website started
 * it, a stranger could start one and talk an admin into approving it. Links are random, short-lived and work once;
 * only their hash is stored. The bot sends them in private chats only.
 */
const INVITE_MS = 3 * 24 * 60 * 60_000;
const CONNECT_MS = 30 * 60_000;
const LOGIN_MS = 10 * 60_000;
const LOGINS_PER_WINDOW = 5;

const random = () => crypto.randomBytes(24).toString("base64url");
const sha = (t: string) => crypto.createHash("sha256").update(t).digest("hex");
const site = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
/** Telegram refuses link buttons that aren't public https, so a bot run from this Mac writes the address out instead. */
const linkable = () => telegramIsSimulated() || site().startsWith("https://");
const deepLink = async (param: string) => `https://t.me/${await botUsername()}?start=${param}`;

export const loginWithTelegram = () => deepLink("login");

type Linked = { adminId: string; chatId: string; tgName: string; alerts: number };
const SELECT = "SELECT admin_id AS adminId, chat_id AS chatId, tg_name AS tgName, alerts FROM admin_telegram";
const byAdmin = (id: string) => db().prepare(`${SELECT} WHERE admin_id = ?`).get(id) as Linked | undefined;
/** The admin this Telegram account belongs to. Someone no longer an admin doesn't count. */
const byChat = (chatId: string) => {
  const t = db().prepare(`${SELECT} WHERE chat_id = ?`).get(chatId) as Linked | undefined;
  return t && isAdmin(t.adminId) ? t : undefined;
};

export function telegramOf(id: string): { tgName: string; alerts: boolean } | null {
  const t = byAdmin(id);
  return t ? { tgName: t.tgName, alerts: !!t.alerts } : null;
}

/* ------------------------------------------------------------------ links */

type Kind = "connect" | "login";
function makeToken(kind: Kind, adminId: string, ms: number): string {
  const token = random();
  // a new connect link replaces the last one, so an invite sent to the wrong person can be cancelled
  if (kind === "connect") db().prepare("DELETE FROM admin_tokens WHERE kind = 'connect' AND admin_id = ?").run(adminId);
  db().prepare("DELETE FROM admin_tokens WHERE expires_at < ?").run(now() - 24 * 60 * 60_000);
  db().prepare("INSERT INTO admin_tokens (token_hash, kind, admin_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)").run(sha(token), kind, adminId, now(), now() + ms);
  return token;
}

const peek = (kind: Kind, token: string) => {
  const t = db().prepare("SELECT admin_id AS adminId FROM admin_tokens WHERE token_hash = ? AND kind = ? AND used_at IS NULL AND expires_at > ?").get(sha(token), kind, now()) as { adminId: string } | undefined;
  return t && isAdmin(t.adminId) ? t.adminId : undefined;
};

/** Use a link up. Of two tries at the same moment only one succeeds. */
function spend(kind: Kind, token: string): string | undefined {
  const id = peek(kind, token);
  const won = id && db().prepare("UPDATE admin_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL").run(now(), sha(token)).changes;
  return won ? id : undefined;
}

/** For a super admin to send to someone abroad. */
export const inviteLink = (adminId: string) => deepLink(`admin_${makeToken("connect", adminId, INVITE_MS)}`);
/** For an admin who is signed in already and wants alerts. */
export const connectLink = (adminId: string) => deepLink(`admin_${makeToken("connect", adminId, CONNECT_MS)}`);

export const invitePending = (adminId: string) =>
  !!db().prepare("SELECT 1 FROM admin_tokens WHERE kind = 'connect' AND admin_id = ? AND used_at IS NULL AND expires_at > ?").get(adminId, now());

/** Whom a sign-in link is for, without using it up (Telegram and browsers fetch links ahead of time). */
export function loginFor(token: string): string | undefined {
  const id = peek("login", token);
  return id && adminName(id);
}

export function spendLogin(token: string): string {
  const id = spend("login", token);
  if (!id) throw new HttpError(403, "This sign-in link has been used or is too old. Send /login to the IslandHero bot for a new one.");
  return id;
}

/* ------------------------------------------------------------------ settings */

export function setAlerts(id: string, on: boolean): void {
  if (!db().prepare("UPDATE admin_telegram SET alerts = ? WHERE admin_id = ?").run(on ? 1 : 0, id).changes) throw new HttpError(409, "Connect Telegram first.");
}

/** When someone stops being an admin: forget their Telegram, their links, and (having no phone of their own) their sign-ins. */
export function forgetAdmin(id: string): void {
  db().prepare("DELETE FROM admin_telegram WHERE admin_id = ?").run(id);
  db().prepare("DELETE FROM admin_tokens WHERE admin_id = ?").run(id);
  if (id.startsWith("tg:")) db().prepare("DELETE FROM sessions WHERE phone = ?").run(id);
}

/* ------------------------------------------------------------------ in the bot */

const alertsButton = (on: boolean) => ({ text: on ? "Turn alerts off" : "Turn alerts on", data: "alerts:0" });

async function sendLogin(t: Linked): Promise<void> {
  const recent = (db().prepare("SELECT COUNT(*) AS n FROM admin_tokens WHERE kind = 'login' AND admin_id = ? AND created_at > ?").get(t.adminId, now() - LOGIN_MS) as { n: number }).n;
  if (recent >= LOGINS_PER_WINDOW) {
    await sendMessage(t.chatId, "You have asked for several sign-in links. Please wait a few minutes, or use the last one.");
    return;
  }
  const url = `${site()}/signin/${makeToken("login", t.adminId, LOGIN_MS)}`;
  const text = "<b>Sign in to IslandHero admin</b>\n\nThis link works once, for 10 minutes. Don’t forward it to anyone.";
  if (linkable()) await sendMessage(t.chatId, text, [[{ text: "Sign in", url }]]);
  else await sendMessage(t.chatId, `${text}\n\n${e(url)}`);
}

/**
 * What an admin says to the bot: /start admin_…, /start login, /login, /alerts. Returns true if it was for us.
 * `isPrivate` matters: in a group, a sign-in link would be there for everyone to press.
 */
export async function adminCommand(chatId: string, text: string, isPrivate: boolean, tgName: string): Promise<boolean> {
  const m = /^\/(?:start\s+(?:admin_([A-Za-z0-9_-]{20,64})|(login))|(login)|(alerts))(?:@\w+)?\s*$/.exec(text);
  if (!m) return false;
  if (!isPrivate) return true;
  const [, token, startLogin, login] = m;

  if (token) {
    const id = peek("connect", token);
    const other = byChat(chatId);
    if (!id) await sendMessage(chatId, "This invite has been used or is too old. Please ask an IslandHero super admin for a new one.");
    else if (other && other.adminId !== id) await sendMessage(chatId, `This Telegram account is already connected, as ${e(adminName(other.adminId))}.`);
    else if (spend("connect", token)) {
      db().prepare("DELETE FROM admin_telegram WHERE chat_id = ? OR admin_id = ?").run(chatId, id); // an old account, or a former admin's
      db().prepare("INSERT INTO admin_telegram (admin_id, chat_id, tg_name, alerts, created_at) VALUES (?, ?, ?, 1, ?)").run(id, chatId, tgName.slice(0, 60), now());
      console.log(`[admin] ${id} connected Telegram`);
      await sendMessage(chatId, `Welcome, <b>${e(adminName(id))}</b>. You are an IslandHero ${isSuper(id) ? "super admin" : "admin"}.\n\nYou get a message here for every new request. Send /login to sign in to the website, or /alerts to turn messages on or off.`, [[alertsButton(true)]]);
      await sendLogin(byAdmin(id)!);
    }
    return true;
  }

  const t = byChat(chatId);
  if (!t) await sendMessage(chatId, "This Telegram account isn’t connected to an IslandHero admin. Please ask a super admin for an invite link.");
  else if (startLogin || login) await sendLogin(t);
  else await sendMessage(chatId, toggleAlerts(chatId), [[alertsButton(!!byChat(chatId)!.alerts)]]);
  return true;
}

export function toggleAlerts(chatId: string): string {
  const t = byChat(chatId);
  if (!t) return "This Telegram account isn’t connected to an IslandHero admin.";
  setAlerts(t.adminId, !t.alerts);
  return t.alerts ? "Alerts are off. You can turn them on again any time with /alerts." : "Alerts are on. You get a message for every new request.";
}

/** A message to every subscribed admin, with a button to open the request. Returns how many got it. */
export async function tellAdmins(text: string, requestId: number): Promise<number> {
  const to = (db().prepare(`${SELECT} WHERE alerts = 1`).all() as Linked[]).filter((t) => isAdmin(t.adminId) && (telegramIsSimulated() || isRealChat(t.chatId)));
  const kb: Keyboard | undefined = linkable() ? [[{ text: "Open", url: `${site()}/admin/requests/${requestId}` }]] : undefined;
  let sent = 0;
  for (const t of to) {
    try { await sendMessage(t.chatId, text, kb); sent++; } catch (err) { console.warn(`message to admin ${t.adminId} failed`, err); }
  }
  return sent;
}

/** Tell every subscribed admin about a new request. Never holds up or breaks the alert to Heroes. */
export async function alertAdmins(r: RequestRow, sentToHeroes: number): Promise<void> {
  await tellAdmins(`<b>New request ${e(r.code)}</b>\n${e(r.category)} · ${e(r.area)}\n\n${e(r.text)}\n\n${sentToHeroes ? `Sent to ${sentToHeroes} ${sentToHeroes === 1 ? "Hero" : "Heroes"}.` : "<b>No Hero could be alerted.</b>"}`, r.id);
}
