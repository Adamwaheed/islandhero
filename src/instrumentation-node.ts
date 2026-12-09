import { shouldPoll, startPolling } from "./lib/poller";

// Begin Telegram polling when configured for it (TELEGRAM_MODE=polling, the default outside production).
if (shouldPoll()) startPolling();
