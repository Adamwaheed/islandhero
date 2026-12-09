import { db, now } from "./db";

/** Maldives Meteorological Service alert colours, lowest to highest. */
export const ALERT_LEVELS = ["white", "yellow", "orange", "red"] as const;
export type AlertLevel = (typeof ALERT_LEVELS)[number];

export const ALERT_LABEL: Record<AlertLevel, string> = {
  white: "White alert",
  yellow: "Yellow advisory",
  orange: "Orange warning",
  red: "Red warning",
};

export type Alert = { id: number; level: AlertLevel; message: string; shelters: string; createdAt: number };

/** The alert shown across the site, or null when none is set. */
export function activeAlert(): Alert | null {
  const row = db()
    .prepare("SELECT id, level, message, shelters, created_at AS createdAt FROM alerts WHERE cleared_at IS NULL ORDER BY id DESC LIMIT 1")
    .get() as Alert | undefined;
  return row ?? null;
}

/** Replace any current alert with a new one. */
export function setAlert(level: AlertLevel, message: string, shelters = ""): Alert {
  if (!ALERT_LEVELS.includes(level)) throw new Error(`Level must be one of: ${ALERT_LEVELS.join(", ")}`);
  const text = message.trim();
  if (!text) throw new Error("Write a short message, for example: Cyclone expected tonight. Stay indoors.");
  const t = now();
  const conn = db();
  conn.transaction(() => {
    conn.prepare("UPDATE alerts SET cleared_at = ? WHERE cleared_at IS NULL").run(t);
    conn.prepare("INSERT INTO alerts (level, message, shelters, created_at) VALUES (?, ?, ?, ?)").run(level, text, shelters.trim(), t);
  })();
  return activeAlert()!;
}

/** Take the banner down. Returns how many alerts were cleared. */
export function clearAlert(): number {
  return db().prepare("UPDATE alerts SET cleared_at = ? WHERE cleared_at IS NULL").run(now()).changes;
}
