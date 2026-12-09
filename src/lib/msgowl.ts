/**
 * MessageOwl (https://www.msgowl.com/docs) — Maldivian SMS gateway.
 *   SMS:  POST https://rest.msgowl.com/messages  {recipients, sender_id, body}   (scope: message.write)
 *   OTP:  POST https://otp.msgowl.com/send       {phone_number, code_length}  -> {id, ...}
 *         POST https://otp.msgowl.com/verify     {phone_number, code}         -> {status: true|false}
 * Auth: "Authorization: AccessKey <key>". Numbers are 960XXXXXXX (no plus sign).
 */

const REST = process.env.MSGOWL_REST_URL || "https://rest.msgowl.com"; // override only for testing
const OTP = process.env.MSGOWL_OTP_URL || "https://otp.msgowl.com";

export class MsgOwlError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** +9607771234 -> 9607771234 */
export const owlNumber = (phone: string) => phone.replace(/^\+/, "");

function key(kind: "sms" | "otp") {
  const k = kind === "otp" ? process.env.MSGOWL_OTP_ACCESS_KEY || process.env.MSGOWL_ACCESS_KEY : process.env.MSGOWL_ACCESS_KEY;
  if (!k) throw new MsgOwlError(500, "MSGOWL_ACCESS_KEY is not set.");
  return k;
}

async function call<T>(kind: "sms" | "otp", url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(url, {
    method: init.method || "POST",
    signal: AbortSignal.timeout(10000),
    headers: { Authorization: `AccessKey ${key(kind)}`, "Content-Type": "application/json", Accept: "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  let data: unknown = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text }; }
  if (!res.ok) {
    const msg = (data as { message?: string }).message || `MessageOwl answered ${res.status}`;
    const retry = res.headers.get("retry-after");
    throw new MsgOwlError(res.status, retry ? `${msg} (retry after ${retry}s)` : msg);
  }
  return data as T;
}

/* ---------------- SMS ---------------- */

export async function owlSendSms(phone: string, body: string) {
  const sender = process.env.MSGOWL_SENDER_ID;
  if (!sender) throw new MsgOwlError(500, "MSGOWL_SENDER_ID is not set.");
  return call<{ message: string; id: number }>("sms", `${REST}/messages`, {
    body: { recipients: owlNumber(phone), sender_id: sender, body },
  });
}

export const owlBalance = () => call<{ balance: string }>("sms", `${REST}/balance`, { method: "GET" });
export const owlSenderIds = () => call<unknown>("sms", `${REST}/sms_headers`, { method: "GET" });

/* ---------------- OTP ---------------- */

export async function owlSendOtp(phone: string) {
  return call<{ id: number; phone_number: string; timestamp: string; message_id: number }>("otp", `${OTP}/send`, {
    body: { phone_number: owlNumber(phone), code_length: 6 },
  });
}

export async function owlResendOtp(phone: string, id: number) {
  return call<{ id: number }>("otp", `${OTP}/resend`, { body: { phone_number: owlNumber(phone), id } });
}

/** true when the code is right. A wrong or expired code is false (MessageOwl may answer 200 with status:false, or 4xx). */
export async function owlVerifyOtp(phone: string, code: string): Promise<boolean> {
  try {
    const r = await call<{ status?: boolean }>("otp", `${OTP}/verify`, { body: { phone_number: owlNumber(phone), code } });
    return r.status === true;
  } catch (e) {
    if (e instanceof MsgOwlError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429) return false;
    throw e;
  }
}
