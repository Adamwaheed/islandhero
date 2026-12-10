import crypto from "node:crypto";
import { cookies } from "next/headers";
import { db, now } from "./db";

/*
 * Signing in = having verified a phone number with an OTP on this device.
 * The browser keeps a random token in an httpOnly cookie; the database keeps only its SHA-256.
 */
const COOKIE = "ehee_session";
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const sha = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

export async function startSession(phone: string): Promise<void> {
  const token = crypto.randomBytes(32).toString("base64url");
  db()
    .prepare("INSERT INTO sessions (token_hash, phone, created_at, expires_at, last_seen) VALUES (?, ?, ?, ?, ?)")
    .run(sha(token), phone, now(), now() + TTL_MS, now());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL_MS / 1000,
  });
}

/** Who is signed in: a phone (+960XXXXXXX), or "tg:…" for an admin abroad. Only the admin area should use this. */
export async function sessionId(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = db().prepare("SELECT phone, expires_at FROM sessions WHERE token_hash = ?").get(sha(token)) as
    | { phone: string; expires_at: number }
    | undefined;
  if (!row || row.expires_at < now()) return null;
  db().prepare("UPDATE sessions SET last_seen = ? WHERE token_hash = ?").run(now(), sha(token));
  return row.phone;
}

/** The signed-in phone, or null. Admins abroad have none, so everything that needs a phone asks them for one. */
export async function sessionPhone(): Promise<string | null> {
  const id = await sessionId();
  return id?.startsWith("+") ? id : null;
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(token));
  jar.delete(COOKIE);
}
