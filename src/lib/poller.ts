import { handleUpdate, type TgUpdate } from "./bot";

/*
 * Long-poll Telegram from inside the app — for running on a computer with no public URL.
 * On a server, use TELEGRAM_MODE=webhook and `npm run telegram:set-webhook` instead.
 * Started once per server process (dev reloads keep the same loop via globalThis).
 */
const g = globalThis as unknown as { __eheePoller?: { running: boolean; username?: string; error?: string } };

export const pollerStatus = () => g.__eheePoller || { running: false };

export function shouldPoll() {
  const mode = process.env.TELEGRAM_MODE || (process.env.NODE_ENV === "production" ? "webhook" : "polling");
  return !!process.env.TELEGRAM_BOT_TOKEN && mode === "polling";
}

export function startPolling() {
  if (g.__eheePoller?.running) return g.__eheePoller;
  const state: { running: boolean; username?: string; error?: string } = { running: true };
  g.__eheePoller = state;
  const call = async <T>(method: string, body: object, timeoutMs = 40000) => {
    const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const d = (await res.json()) as { ok: boolean; result: T; description?: string };
    if (!d.ok) throw new Error(`${method}: ${d.description}`);
    return d.result;
  };
  (async () => {
    try {
      state.username = (await call<{ username: string }>("getMe", {})).username;
      const hook = await call<{ url: string }>("getWebhookInfo", {});
      if (hook.url) throw new Error(`a webhook is set (${hook.url}); not polling so it isn't switched off`);
      console.log(`[telegram] polling as @${state.username}`);
    } catch (e) {
      state.running = false;
      state.error = String(e);
      console.error("[telegram] poller not started:", e);
      return;
    }
    let offset = 0;
    while (state.running) {
      try {
        const updates = await call<TgUpdate[]>("getUpdates", { offset, timeout: 30, allowed_updates: ["message", "callback_query"] });
        for (const u of updates) {
          offset = (u.update_id ?? 0) + 1;
          await handleUpdate(u).catch((e) => console.error("[telegram] update failed", e));
        }
        state.error = undefined;
      } catch (e) {
        state.error = String(e);
        if (/Conflict/.test(String(e))) {
          // a webhook was set (e.g. the live server took over the bot) or another poller is running: step aside
          console.error("[telegram] polling stopped: this bot now has a webhook or another poller. Set TELEGRAM_MODE=webhook here.");
          state.running = false;
          break;
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  })();
  return state;
}
