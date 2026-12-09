import { handleUpdate, type TgUpdate } from "@/lib/bot";

export const runtime = "nodejs";

/** Telegram calls this for every message and button tap. Register it with `npm run telegram:set-webhook`. */
export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && req.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return new Response("forbidden", { status: 403 });
  }
  try {
    await handleUpdate((await req.json()) as TgUpdate);
  } catch (e) {
    console.error("telegram update failed", e);
  }
  return Response.json({ ok: true }); // always 200 so Telegram doesn't retry forever
}
