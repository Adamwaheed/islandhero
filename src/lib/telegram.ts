import { db, now } from "./db";

export type Button = { text: string; data: string } | { text: string; url: string };
export type Keyboard = Button[][];

/** Without a bot token, every message goes to the built-in simulator at /dev/telegram instead. */
export const telegramIsSimulated = () => !process.env.TELEGRAM_BOT_TOKEN;

let cachedUsername: string | null = null;

/** The bot's @username: asked from Telegram (getMe) once, so the QR always points at the bot the token belongs to. */
export async function botUsername(): Promise<string> {
  if (cachedUsername) return cachedUsername;
  if (!telegramIsSimulated()) {
    try {
      const me = await api<{ username: string }>("getMe", {});
      cachedUsername = me.username;
      return me.username;
    } catch (e) {
      console.warn("getMe failed, using TELEGRAM_BOT_USERNAME", e);
    }
  }
  return process.env.TELEGRAM_BOT_USERNAME || "IslandHeroBot";
}

export async function botLink(token: string) {
  return `https://t.me/${await botUsername()}?start=hero_${token}`;
}

/** Chat ids starting with "dev-" belong to the simulator (and sample Heroes); a real bot can't message them. */
export const isRealChat = (chatId: string) => !chatId.startsWith("dev-");

async function api<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!data.ok) throw new Error(`Telegram ${method}: ${data.description}`);
  return data.result;
}

const markup = (kb?: Keyboard) =>
  kb && kb.length
    ? { inline_keyboard: kb.map((row) => row.map((b) => ("url" in b ? { text: b.text, url: b.url } : { text: b.text, callback_data: b.data }))) }
    : { inline_keyboard: [] };

/** Send an HTML-formatted message; returns its message id. */
export async function sendMessage(chatId: string, html: string, kb?: Keyboard): Promise<number> {
  if (telegramIsSimulated()) {
    const r = db()
      .prepare("INSERT INTO dev_messages (chat_id, text, buttons, created_at) VALUES (?, ?, ?, ?)")
      .run(chatId, html, kb ? JSON.stringify(kb) : null, now());
    return Number(r.lastInsertRowid);
  }
  const msg = await api<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    text: html,
    parse_mode: "HTML",
    reply_markup: markup(kb),
  });
  return msg.message_id;
}

/** Replace a message's text and buttons (pass no keyboard to remove the buttons). */
export async function editMessage(chatId: string, messageId: number, html: string, kb?: Keyboard): Promise<void> {
  if (telegramIsSimulated()) {
    db()
      .prepare("UPDATE dev_messages SET text = ?, buttons = ?, edited_at = ? WHERE message_id = ? AND chat_id = ?")
      .run(html, kb ? JSON.stringify(kb) : null, now(), messageId, chatId);
    return;
  }
  try {
    await api("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: html,
      parse_mode: "HTML",
      reply_markup: markup(kb),
    });
  } catch (e) {
    // "message is not modified" and deleted messages are harmless
    console.warn(String(e));
  }
}

export async function answerCallback(callbackId: string, text: string): Promise<void> {
  if (telegramIsSimulated() || !callbackId) return;
  await api("answerCallbackQuery", { callback_query_id: callbackId, text, show_alert: false }).catch(() => {});
}
