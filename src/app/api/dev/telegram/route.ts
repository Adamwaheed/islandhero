import { handleUpdate } from "@/lib/bot";
import { db } from "@/lib/db";
import { telegramIsSimulated } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Only available while no real bot token is configured (and never in production). */
const enabled = () => telegramIsSimulated() && process.env.NODE_ENV !== "production";
const off = () => Response.json({ error: "The simulator is off because a real Telegram bot is configured." }, { status: 404 });

export async function GET(req: Request) {
  if (!enabled()) return off();
  const chat = new URL(req.url).searchParams.get("chat");
  const heroes = db()
    .prepare("SELECT id, nickname, area, start_token AS token, chat_id AS chatId FROM heroes ORDER BY id DESC")
    .all();
  const messages = chat
    ? db().prepare("SELECT message_id AS id, text, buttons, created_at AS at, edited_at AS editedAt FROM dev_messages WHERE chat_id = ? ORDER BY message_id").all(chat)
    : [];
  const sms = db().prepare("SELECT phone, message, created_at AS at FROM sms_log ORDER BY id DESC LIMIT 12").all();
  return Response.json({ heroes, messages, sms });
}

/** Simulate the Hero pressing Start, typing a message (e.g. /phone), or tapping a button. */
export async function POST(req: Request) {
  if (!enabled()) return off();
  const body = (await req.json()) as { chat: string; start?: string; text?: string; data?: string; messageId?: number };
  let reply: string | undefined;
  if (body.start) {
    reply = await handleUpdate({ message: { chat: { id: body.chat }, text: `/start hero_${body.start}` } });
  } else if (body.text) {
    reply = await handleUpdate({ message: { chat: { id: body.chat }, text: body.text } });
  } else if (body.data) {
    reply = await handleUpdate({
      callback_query: { id: "", data: body.data, from: { id: body.chat }, message: { message_id: body.messageId, chat: { id: body.chat } } },
    });
  }
  return Response.json({ reply });
}
