import { groupAreas } from "./areas";
import { db, now } from "./db";
import { MsgOwlError } from "./msgowl";
import { NoAnswer } from "./slow-http";
import { sendSms } from "./sms";
import { SMS_MAX_PARTS, SMS_PREFIX, smsParts } from "./sms-parts";
import { HttpError } from "./util";

/*
 * One SMS to everyone who asked for help. Each costs money and can't be taken back, so: super admins only, one per phone
 * number, and nobody is ever texted the same message twice. If we can't tell whether one arrived, it is marked
 * "unsure" and left alone. Like group chat, a queue in the database and one worker, so a restart carries on.
 */
export type SmsAudience = "now" | "ever"; // waiting or being helped right now | everyone who has ever asked
export type SmsBlast = { id: number; audience: SmsAudience; area: string; body: string; createdAt: number; total: number; sent: number; failed: number; unsure: number };

/** People whose only requests were removed as bad are left out. */
function phones(audience: SmsAudience, area: string): string[] {
  return (
    db()
      .prepare(
        `SELECT DISTINCT phone FROM requests WHERE code IS NOT NULL AND removed_at IS NULL
           AND (@ever = 1 OR status IN ('open', 'accepted')) AND (@area = '' OR area IN (SELECT value FROM json_each(@in))) ORDER BY phone`,
      )
      .all({ ever: audience === "ever" ? 1 : 0, area, in: JSON.stringify(groupAreas(area)) }) as { phone: string }[]
  ).map((r) => r.phone).filter((p) => /^\+960[79]\d{6}$/.test(p)); // mobiles only
}

export function checkSmsAudience(audience: unknown, area: unknown): { audience: SmsAudience; area: string } {
  if ((audience !== "now" && audience !== "ever") || typeof area !== "string") throw new HttpError(400, "Choose who to text.");
  return { audience, area };
}

export function smsOverview(audience: SmsAudience, area: string) {
  return {
    count: phones(audience, area).length,
    areas: (db().prepare("SELECT DISTINCT r.area FROM requests r LEFT JOIN areas a ON a.name = r.area WHERE r.code IS NOT NULL AND r.removed_at IS NULL ORDER BY a.sort, r.area").all() as { area: string }[]).map((r) => r.area),
    blasts: db()
      .prepare(
        `SELECT b.id, b.audience, b.area, b.body, b.created_at AS createdAt, COUNT(s.phone) AS total,
           COALESCE(SUM(s.status = 'sent'), 0) AS sent, COALESCE(SUM(s.status = 'failed'), 0) AS failed, COALESCE(SUM(s.status = 'unsure'), 0) AS unsure
         FROM sms_blasts b LEFT JOIN sms_blast_sends s ON s.blast_id = b.id GROUP BY b.id ORDER BY b.id DESC LIMIT 30`,
      )
      .all() as SmsBlast[],
  };
}

/** `expect` is the number of people the super admin saw on the button: if that changed meanwhile, they get to look again. */
export function sendToAll(audience: SmsAudience, area: string, input: string, expect: number, owner: string): void {
  const body = input.trim();
  if (!body) throw new HttpError(400, "Type a message first.");
  if (smsParts(SMS_PREFIX + body) > SMS_MAX_PARTS) throw new HttpError(400, "That is too long. Please shorten it.");
  const to = phones(audience, area);
  if (!to.length) throw new HttpError(409, "There is no one to text.");
  if (to.length !== expect) throw new HttpError(409, `This would now go to ${to.length} ${to.length === 1 ? "person" : "people"}. Check and press Send again.`);
  if (db().prepare("SELECT 1 FROM sms_blasts WHERE body = ? AND created_at > ?").get(body, now() - 10 * 60_000))
    throw new HttpError(409, "That same message was sent in the last 10 minutes.");
  db().transaction(() => {
    const id = db().prepare("INSERT INTO sms_blasts (audience, area, body, owner_phone, created_at) VALUES (?, ?, ?, ?, ?)").run(audience, area, body, owner, now()).lastInsertRowid;
    const queue = db().prepare("INSERT INTO sms_blast_sends (blast_id, phone, status) VALUES (?, ?, 'wait')");
    for (const p of to) queue.run(id, p);
  })();
  void pump();
}

const g = globalThis as unknown as { __eheeSmsPump?: boolean; __eheeSmsTimer?: ReturnType<typeof setInterval> };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const GIVE_UP_MS = 3 * 60 * 60_000;

async function pump(): Promise<void> {
  if (g.__eheeSmsPump) return;
  g.__eheeSmsPump = true;
  try {
    for (;;) {
      const job = db()
        .prepare("SELECT s.blast_id, s.phone, b.body, b.created_at FROM sms_blast_sends s JOIN sms_blasts b ON b.id = s.blast_id WHERE s.status = 'wait' ORDER BY s.blast_id, s.phone LIMIT 1")
        .get() as { blast_id: number; phone: string; body: string; created_at: number } | undefined;
      if (!job) return;
      const mark = (status: string) => db().prepare("UPDATE sms_blast_sends SET status = ? WHERE blast_id = ? AND phone = ?").run(status, job.blast_id, job.phone);
      if (now() - job.created_at > GIVE_UP_MS) { mark("failed"); continue; }
      mark("sending");
      try {
        await sendSms(job.phone, SMS_PREFIX + job.body);
        mark("sent");
      } catch (err) {
        console.warn(`sms to everyone ${job.blast_id}: one failed`, err);
        if (err instanceof NoAnswer) mark("unsure");
        else if (err instanceof MsgOwlError && err.status === 429) { mark("wait"); await sleep(30_000); }
        else mark("failed");
      }
      await sleep(250);
    }
  } catch (err) {
    console.error("[sms to everyone]", err);
  } finally {
    g.__eheeSmsPump = false;
  }
}

/** Runs for as long as the server does. */
export function startSmsPump() {
  if (g.__eheeSmsTimer) return;
  // whatever was being sent when the server stopped may or may not have gone out
  db().prepare("UPDATE sms_blast_sends SET status = 'unsure' WHERE status = 'sending'").run();
  g.__eheeSmsTimer = setInterval(() => void pump(), 15_000);
}
