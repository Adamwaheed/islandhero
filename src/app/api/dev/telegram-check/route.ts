import { pollerStatus, shouldPoll, startPolling } from "@/lib/poller";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Development only, localhost only: is the Telegram bot token valid, and is a webhook already set? Never returns the token. */
export async function GET(req: Request) {
  const host = (req.headers.get("host") || "").split(":")[0];
  if (process.env.NODE_ENV === "production" || (host !== "localhost" && host !== "127.0.0.1")) return new Response("not found", { status: 404 });
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) return Response.json({ ok: false, error: "TELEGRAM_BOT_TOKEN is empty" });
  const get = async (m: string) => (await fetch(`https://api.telegram.org/bot${t}/${m}`, { signal: AbortSignal.timeout(10000) })).json();
  // start the in-app poller now if it should be running (it normally starts with the server)
  const poller = shouldPoll() ? startPolling() : pollerStatus();
  await new Promise((r) => setTimeout(r, 1500));
  const me = await get("getMe");
  const hook = await get("getWebhookInfo");
  return Response.json({ ok: me.ok, bot: me.result ? { username: me.result.username, name: me.result.first_name } : me.description, webhook: hook.result?.url || "(none)", pendingUpdates: hook.result?.pending_update_count, poller: { running: poller.running, as: poller.username, error: poller.error } });
}
