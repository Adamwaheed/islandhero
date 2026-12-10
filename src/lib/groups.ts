import { groupAreas } from "./areas";
import { db, now, type HeroRow } from "./db";
import { isRealChat, sendMessage, telegramIsSimulated, type Keyboard } from "./telegram";
import { escapeHtml as e, HttpError } from "./util";

/*
 * Group chat with Heroes: an admin writes to all of them, or to one island, and each gets it in Telegram.
 * A Hero who uses Telegram's Reply on a group message answers the group; the team sees it here, and (unless an
 * admin turned that off) the other Heroes get it too. Only an explicit Reply goes to the group, so nothing a Hero
 * types to the bot otherwise can reach everyone by accident.
 *
 * Telegram limits how fast a bot may send, so messages wait in group_sends and one worker sends them in turn.
 * The queue is in the database: a restart carries on where it stopped.
 */

/** "" = all Heroes, otherwise an island's name. */
export type Audience = string;
const label = (a: Audience) => (a ? `Heroes in ${a}` : "all Heroes");

type Member = HeroRow & { group_muted: number };

/** The Heroes we can reach, one per Telegram account. */
function members(audience: Audience): Member[] {
  return (db().prepare("SELECT * FROM heroes WHERE chat_id IS NOT NULL AND (@a = '' OR area IN (SELECT value FROM json_each(@in))) ORDER BY id").all({ a: audience, in: JSON.stringify(groupAreas(audience)) }) as Member[])
    .filter((h) => telegramIsSimulated() || isRealChat(h.chat_id!));
}

const settings = (a: Audience) =>
  (db().prepare("SELECT share, read_id AS readId FROM group_settings WHERE audience = ?").get(a) as { share: number; readId: number } | undefined) ?? { share: 1, readId: 0 };

function set(a: Audience, col: "share" | "read_id", v: number) {
  db().prepare(`INSERT INTO group_settings (audience, ${col}) VALUES (?, ?) ON CONFLICT(audience) DO UPDATE SET ${col} = excluded.${col}`).run(a, v);
}

/* ------------------------------------------------------------------ for admins */

export type GroupInfo = { audience: Audience; members: number; unread: number; lastAt: number | null };
export type GroupPost = { id: number; sender: "admin" | "hero"; name: string | null; heroId: number | null; body: string; createdAt: number; total: number; sent: number; failed: number };

const unreadIn = (a: Audience) =>
  (db().prepare("SELECT COUNT(*) AS n FROM group_posts WHERE audience = ? AND sender = 'hero' AND id > ?").get(a, settings(a).readId) as { n: number }).n;

/** All Heroes, then every island that has Heroes (or an old conversation). */
export function listGroups(): GroupInfo[] {
  const areas = db()
    .prepare("SELECT name FROM areas WHERE name IN (SELECT area FROM heroes WHERE chat_id IS NOT NULL) OR name IN (SELECT audience FROM group_posts) ORDER BY sort, name")
    .all() as { name: string }[];
  return ["", ...areas.map((a) => a.name)].map((audience) => ({
    audience,
    members: members(audience).length,
    unread: unreadIn(audience),
    lastAt: (db().prepare("SELECT MAX(created_at) AS t FROM group_posts WHERE audience = ?").get(audience) as { t: number | null }).t,
  }));
}

export const groupsUnread = () => listGroups().reduce((n, g) => n + g.unread, 0);

export function checkAudience(a: unknown): Audience {
  if (typeof a === "string" && listGroups().some((g) => g.audience === a)) return a;
  throw new HttpError(404, "That group doesn’t exist.");
}

export function groupDetail(audience: Audience) {
  const posts = db()
    .prepare(
      `SELECT p.id, p.sender, h.nickname || ', ' || h.area AS name, p.hero_id AS heroId, p.body, p.created_at AS createdAt,
         (SELECT COUNT(*) FROM group_sends s WHERE s.post_id = p.id) AS total,
         (SELECT COUNT(*) FROM group_sends s WHERE s.post_id = p.id AND s.status = 'sent') AS sent,
         (SELECT COUNT(*) FROM group_sends s WHERE s.post_id = p.id AND s.status = 'failed') AS failed
       FROM group_posts p LEFT JOIN heroes h ON h.id = p.hero_id WHERE p.audience = ? ORDER BY p.id DESC LIMIT 200`,
    )
    .all(audience) as GroupPost[];
  return { groups: listGroups(), audience, share: !!settings(audience).share, posts: posts.reverse() };
}

export function adminPost(audience: Audience, input: string, admin: string): void {
  const body = input.trim();
  if (!body) throw new HttpError(400, "Type a message first.");
  if (body.length > 1000) throw new HttpError(400, "Please keep messages under 1000 characters.");
  const to = members(audience);
  if (!to.length) throw new HttpError(409, "No Hero in this group is on Telegram yet.");
  // a double click, or two admins pressing at once, must not message everyone twice
  const same = db().prepare("SELECT 1 FROM group_posts WHERE audience = ? AND sender = 'admin' AND body = ? AND created_at > ?").get(audience, body, now() - 60_000);
  if (same) throw new HttpError(409, "That message was just sent.");
  post(audience, body, to, null, admin);
}

export const setShare = (a: Audience, on: boolean) => set(a, "share", on ? 1 : 0);
export const markGroupRead = (a: Audience, upTo: number) => set(a, "read_id", Math.max(settings(a).readId, upTo));

function post(audience: Audience, body: string, to: Member[], hero: HeroRow | null, admin: string | null) {
  db().transaction(() => {
    const id = db()
      .prepare("INSERT INTO group_posts (audience, sender, hero_id, admin_phone, body, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(audience, hero ? "hero" : "admin", hero?.id ?? null, admin, body, now()).lastInsertRowid;
    const queue = db().prepare("INSERT INTO group_sends (post_id, hero_id, status) VALUES (?, ?, 'wait')");
    for (const h of to) queue.run(id, h.id);
  })();
  void pump();
}

/* ------------------------------------------------------------------ from Heroes, in Telegram */

/** Which group a Hero is answering, if the message they replied to was a group message. */
export function groupOf(heroId: number, tgMessageId: number): Audience | undefined {
  return (
    db().prepare("SELECT p.audience FROM group_sends s JOIN group_posts p ON p.id = s.post_id WHERE s.hero_id = ? AND s.tg_message_id = ?").get(heroId, tgMessageId) as
      | { audience: Audience }
      | undefined
  )?.audience;
}

export async function heroPost(hero: HeroRow, audience: Audience, text: string): Promise<void> {
  const recent = (db().prepare("SELECT COUNT(*) AS n FROM group_posts WHERE hero_id = ? AND created_at > ?").get(hero.id, now() - 60_000) as { n: number }).n;
  if (recent >= 5) {
    await sendMessage(hero.chat_id!, "That was a lot of messages in a minute, so the last one wasn’t sent to the group. Please wait a moment.");
    return;
  }
  const share = !!settings(audience).share;
  post(audience, text.slice(0, 1000), share ? members(audience).filter((h) => h.id !== hero.id && !h.group_muted) : [], hero, null);
}

/** The button under group messages. The team's own messages still arrive. */
export function toggleMute(heroId: number): string {
  db().prepare("UPDATE heroes SET group_muted = 1 - group_muted WHERE id = ?").run(heroId);
  const on = (db().prepare("SELECT group_muted AS m FROM heroes WHERE id = ?").get(heroId) as { m: number }).m;
  return on ? "Muted. You will only get group messages from the IslandHero team." : "Unmuted. You will see other Heroes’ messages again.";
}

/* ------------------------------------------------------------------ the sender */

type Job = { post_id: number; hero_id: number; audience: Audience; sender: string; body: string; created_at: number; name: string | null; from_area: string | null; chat_id: string | null };
const g = globalThis as unknown as { __eheePump?: boolean; __eheePumpTimer?: ReturnType<typeof setInterval> };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const GIVE_UP_MS = 60 * 60_000;

async function pump(): Promise<void> {
  if (g.__eheePump) return;
  g.__eheePump = true;
  try {
    for (;;) {
      const job = db()
        .prepare(
          `SELECT s.post_id, s.hero_id, p.audience, p.sender, p.body, p.created_at, f.nickname AS name, f.area AS from_area, h.chat_id
           FROM group_sends s JOIN group_posts p ON p.id = s.post_id JOIN heroes h ON h.id = s.hero_id LEFT JOIN heroes f ON f.id = p.hero_id
           WHERE s.status = 'wait' ORDER BY s.post_id, s.hero_id LIMIT 1`,
        )
        .get() as Job | undefined;
      if (!job) return;
      const done = (status: "sent" | "failed", tgId: number | null = null) =>
        db().prepare("UPDATE group_sends SET status = ?, tg_message_id = ? WHERE post_id = ? AND hero_id = ?").run(status, tgId, job.post_id, job.hero_id);
      if (!job.chat_id || now() - job.created_at > GIVE_UP_MS) { done("failed"); continue; }
      try {
        const share = !!settings(job.audience).share;
        const from = job.sender === "admin" ? "<b>IslandHero team</b>" : `<b>${e(job.name ?? "A Hero")}</b>, ${e(job.from_area ?? "")}`;
        const hint = job.sender !== "admin" ? "" : share
          ? `\n\n<i>To answer, reply to this message: hold it and tap Reply. ${job.audience ? `Every Hero in ${e(job.audience)}` : "Every Hero"} will see it.</i>`
          : "\n\n<i>To answer, reply to this message: hold it and tap Reply. Only the IslandHero team will see it.</i>";
        const kb: Keyboard | undefined = share ? [[{ text: "Mute / unmute other Heroes", data: "mute:0" }]] : undefined;
        done("sent", await sendMessage(job.chat_id, `${from} · to ${e(label(job.audience))}\n\n${e(job.body)}${hint}`, kb));
      } catch (err) {
        const wait = /retry after (\d+)/i.exec(String(err));
        if (wait) { await sleep((Number(wait[1]) + 1) * 1000); continue; } // Telegram asked us to slow down: same one again
        console.warn(`group message ${job.post_id} to hero ${job.hero_id} failed`, err);
        done("failed");
      }
      await sleep(60); // about 15 a second, leaving room for urgent alerts
    }
  } catch (err) {
    console.error("[group chat]", err);
  } finally {
    g.__eheePump = false;
  }
}

/** Runs for as long as the server does: picks up anything left waiting by a restart. */
export function startPump() {
  g.__eheePumpTimer ??= setInterval(() => void pump(), 15_000);
}
