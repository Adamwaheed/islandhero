import crypto from "node:crypto";
import { db, now } from "./db";
import { MsgOwlError, owlSendOtp, owlVerifyOtp } from "./msgowl";
import { sendSms, smsIsSimulated } from "./sms";
import { HttpError } from "./util";

/*
 * One-time codes for both flows (asking for help, joining as a Hero).
 *
 * OTP_PROVIDER=local (default): we make the 6-digit code, store only its HMAC, and text it with sendSms()
 *                               (console in development, or SMS_PROVIDER=msgowl in production).
 * OTP_PROVIDER=msgowl:          MessageOwl's OTP service makes, texts and checks the code
 *                               (https://otp.msgowl.com/send and /verify). We still keep our own record so the
 *                               form data, expiry, attempt limit and "used once" rules stay here.
 */

const TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_PER_WINDOW = 3;
const WINDOW_MS = 10 * 60 * 1000;

export type OtpPurpose = "request" | "hero" | "login";
const provider = () => (process.env.OTP_PROVIDER === "msgowl" ? "msgowl" : "local");

const hash = (id: string, code: string) =>
  crypto.createHmac("sha256", process.env.OTP_SECRET || "dev-secret").update(`${id}:${code}`).digest("hex");

function gatewayError(e: unknown): never {
  console.error("[otp gateway]", e);
  if (e instanceof MsgOwlError && e.status === 429) throw new HttpError(429, "Too many codes are being sent right now. Please try again in a minute.");
  throw new HttpError(502, "We could not send the code just now. Please try again.");
}

/** Create a code, text it, and return its id. In development with simulated SMS, the code is returned too. */
export async function issueOtp(phone: string, purpose: OtpPurpose, payload: unknown) {
  const recent = db()
    .prepare("SELECT COUNT(*) AS n FROM otps WHERE phone = ? AND created_at > ?")
    .get(phone, now() - WINDOW_MS) as { n: number };
  if (recent.n >= MAX_PER_WINDOW) throw new HttpError(429, "Too many codes sent to this number. Please wait 10 minutes.");

  const id = crypto.randomUUID();
  const insert = (codeHash: string, ref: string | null) =>
    db()
      .prepare(
        "INSERT INTO otps (id, phone, purpose, code_hash, payload, expires_at, created_at, provider, provider_ref) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(id, phone, purpose, codeHash, JSON.stringify(payload), now() + TTL_MS, now(), provider(), ref);

  if (provider() === "msgowl") {
    let ref: string;
    try {
      ref = String((await owlSendOtp(phone)).id);
    } catch (e) {
      gatewayError(e);
    }
    insert("", ref);
    return { otpId: id, devCode: undefined };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  insert(hash(id, code), null);
  try {
    await sendSms(phone, `Your IslandHero code is ${code}. It expires in 5 minutes.`);
  } catch (e) {
    db().prepare("DELETE FROM otps WHERE id = ?").run(id);
    gatewayError(e);
  }
  const showCode = smsIsSimulated() && process.env.NODE_ENV !== "production";
  return { otpId: id, devCode: showCode ? code : undefined };
}

type OtpRow = {
  id: string; phone: string; purpose: string; code_hash: string; payload: string;
  attempts: number; consumed: number; expires_at: number; provider: string; provider_ref: string | null;
};

/** Check a code. On success the OTP is consumed and its phone and payload are returned. */
export async function verifyOtp<T>(otpId: string, code: string, purpose: OtpPurpose): Promise<{ phone: string; payload: T }> {
  const row = db().prepare("SELECT * FROM otps WHERE id = ?").get(otpId) as OtpRow | undefined;
  if (!row || row.purpose !== purpose) throw new HttpError(400, "This code is not valid. Please ask for a new one.");
  if (row.consumed) throw new HttpError(400, "This code was already used.");
  if (row.expires_at < now()) throw new HttpError(400, "This code has expired. Please ask for a new one.");
  if (row.attempts >= MAX_ATTEMPTS) throw new HttpError(429, "Too many wrong tries. Please ask for a new code.");

  const clean = String(code).replace(/\D/g, "");
  if (clean.length !== 6) throw new HttpError(400, "Enter all 6 digits.");

  let ok: boolean;
  if (row.provider === "msgowl") {
    // count the try before asking the gateway, so the limit holds even if the call fails
    db().prepare("UPDATE otps SET attempts = attempts + 1 WHERE id = ?").run(row.id);
    try {
      ok = await owlVerifyOtp(row.phone, clean);
    } catch (e) {
      gatewayError(e);
    }
  } else {
    ok = crypto.timingSafeEqual(Buffer.from(hash(row.id, clean)), Buffer.from(row.code_hash));
    if (!ok) db().prepare("UPDATE otps SET attempts = attempts + 1 WHERE id = ?").run(row.id);
  }
  if (!ok) throw new HttpError(400, "That code does not match. Try again.");

  const claimed = db().prepare("UPDATE otps SET consumed = 1 WHERE id = ? AND consumed = 0").run(row.id);
  if (claimed.changes !== 1) throw new HttpError(400, "This code was already used.");
  return { phone: row.phone, payload: JSON.parse(row.payload) as T };
}
