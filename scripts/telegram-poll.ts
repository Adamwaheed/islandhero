/**
 * Local development with a REAL bot but no public URL:
 *   npm run telegram:poll
 * Long-polls Telegram for updates and runs them through the same handler as the webhook.
 * (Telegram does not allow polling while a webhook is set, so this removes any webhook first.)
 */
import "dotenv/config";
import { handleUpdate, type TgUpdate } from "../src/lib/bot";

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("Set TELEGRAM_BOT_TOKEN in .env first.");
  process.exit(1);
}
const call = async (method: string, body: object) =>
  (await (await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })).json()) as { ok: boolean; result: TgUpdate[]; description?: string };

async function main() {
  const me = (await call("getMe", {})) as unknown as { ok: boolean; result: { username: string }; description?: string };
  if (!me.ok) throw new Error(`Bot token rejected: ${me.description}`);
  // Don't silently steal a bot that is already wired to a live server.
  const info = (await call("getWebhookInfo", {})) as unknown as { result: { url: string } };
  if (info.result.url && !process.argv.includes("--force")) {
    console.error(`@${me.result.username} already has a webhook: ${info.result.url}`);
    console.error("Polling would switch it off. Run again with --force if that is what you want.");
    process.exit(1);
  }
  if (info.result.url) await call("deleteWebhook", {});
  console.log(`Bot @${me.result.username} connected. Polling Telegram for updates… (Ctrl+C to stop)`);
  let offset = 0;
  for (;;) {
    try {
      const res = await call("getUpdates", { offset, timeout: 30, allowed_updates: ["message", "callback_query"] });
      if (!res.ok) throw new Error(res.description);
      for (const u of res.result) {
        offset = (u.update_id ?? 0) + 1;
        await handleUpdate(u).catch((e) => console.error("update failed", e));
      }
    } catch (e) {
      console.error(String(e));
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}
main();
