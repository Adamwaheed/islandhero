import { startRelays } from "./lib/dispatch";
import { startEscalation } from "./lib/escalation";
import { startPump } from "./lib/groups";
import { startSmsPump } from "./lib/sms-all";
import { shouldPoll, startPolling } from "./lib/poller";

// Begin Telegram polling when configured for it (TELEGRAM_MODE=polling, the default outside production).
if (shouldPoll()) startPolling();
// Keep asking Heroes one by one where an admin started that.
startRelays();
// Send group messages a restart interrupted.
startPump();
startSmsPump();
// Reminders, the SMS to people still waiting, coordinators, and requests held during a red warning.
startEscalation();
