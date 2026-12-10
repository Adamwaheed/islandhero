import { db } from "./db";
import { prettyPhone } from "./util";

/**
 * Admins are known by their phone number, or, for those abroad who sign in with Telegram, by an id starting "tg:".
 * This is how to show either to people.
 */
export const isTelegramId = (id: string) => id.startsWith("tg:");

export function adminName(id: string): string {
  const row = db().prepare("SELECT name FROM admins WHERE phone = ?").get(id) as { name: string } | undefined;
  return row?.name || (isTelegramId(id) ? "Admin" : prettyPhone(id));
}
