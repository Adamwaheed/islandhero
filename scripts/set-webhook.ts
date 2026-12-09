/**
 * Production: point Telegram at this app's webhook.
 *   APP_URL=https://ehee.example.mv npm run telegram:set-webhook
 */
import "dotenv/config";

const token = process.env.TELEGRAM_BOT_TOKEN;
const url = process.env.APP_URL || "";
if (!token || !url.startsWith("https://")) {
  console.error("Set TELEGRAM_BOT_TOKEN and an https APP_URL in .env first.");
  process.exit(1);
}
async function main() {
const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    url: `${url.replace(/\/$/, "")}/api/telegram/webhook`,
    secret_token: process.env.TELEGRAM_WEBHOOK_SECRET || undefined,
    allowed_updates: ["message", "callback_query"],
  }),
});
console.log(await res.json());
}
main();
