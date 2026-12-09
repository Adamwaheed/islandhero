import { startEscalation } from "./lib/escalation";
import { shouldPoll, startPolling } from "./lib/poller";

// Begin Telegram polling when configured for it (TELEGRAM_MODE=polling, the default outside production).
if (shouldPoll()) startPolling();

// Reminders, SMS nudges, the coordinator hand-off and releasing requests held during a red warning.
startEscalation();
