import { db, now } from "./db";
import { owlSendSms } from "./msgowl";

/**
 * Send an SMS (requester updates: "Hero accepted", "completed"; and our own OTP codes when OTP_PROVIDER=local).
 *  SMS_PROVIDER=console (default) — print to the server log and the sms_log table (shown in /dev/telegram).
 *  SMS_PROVIDER=msgowl            — MessageOwl REST API (needs MSGOWL_ACCESS_KEY and MSGOWL_SENDER_ID).
 *  SMS_PROVIDER=webhook           — POST {to, message} to SMS_WEBHOOK_URL (any other gateway behind an adapter).
 */
export async function sendSms(to: string, message: string): Promise<void> {
  db().prepare("INSERT INTO sms_log (phone, message, created_at) VALUES (?, ?, ?)").run(to, message, now());
  const provider = process.env.SMS_PROVIDER || "console";
  if (provider === "msgowl") {
    await owlSendSms(to, message);
    return;
  }
  if (provider === "webhook" && process.env.SMS_WEBHOOK_URL) {
    const res = await fetch(process.env.SMS_WEBHOOK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.SMS_WEBHOOK_TOKEN ? { Authorization: `Bearer ${process.env.SMS_WEBHOOK_TOKEN}` } : {}),
      },
      body: JSON.stringify({ to, message }),
    });
    if (!res.ok) throw new Error(`SMS gateway answered ${res.status}`);
    return;
  }
  console.log(`[sms → ${to}] ${message}`);
}

/** Requester notices should never break the Telegram flow: log and carry on if the gateway fails. */
export async function sendSmsSafe(to: string, message: string): Promise<void> {
  try {
    await sendSms(to, message);
  } catch (e) {
    console.error(`[sms failed → ${to}]`, e);
  }
}

export const smsIsSimulated = () => (process.env.SMS_PROVIDER || "console") === "console";
