import crypto from "node:crypto";
import { adminCommand, alertAdmins, toggleAlerts } from "./admin-telegram";
import { alertAreas } from "./areas";
import { db, getHero, getRequest, now, type HeroRow, type RequestRow } from "./db";
import { sendSmsSafe as sendSms } from "./sms"; // never throws; not awaited, so a slow gateway doesn't hold up Telegram
import { activeRequestFor, addMessage, chatLink, chatToken } from "./chat";
import { groupOf, heroPost, toggleMute } from "./groups";
import { heroToTeam, isFromTeam } from "./hero-chat";
import { answerCallback, editMessage, isRealChat, sendMessage, telegramIsSimulated, type Keyboard } from "./telegram";
import { escapeHtml as e, prettyPhone } from "./util";

/* ------------------------------------------------------------------ messages */

const time = (t: number) =>
  new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Indian/Maldives" });

function alertText(r: RequestRow) {
  return `<b>New help request ${r.code}</b>\n${e(r.category)} · ${e(r.area)} · ${time(r.created_at)}\n\n${e(r.text)}`;
}

/** Telegram refuses link buttons that aren't public https, so a bot run from this Mac leaves it out. */
function detailsLink(token: string): Keyboard {
  const site = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return telegramIsSimulated() || site.startsWith("https://") ? [[{ text: "See details", url: `${site}/h/${token}` }]] : [];
}

const alertButtons = (r: RequestRow, token: string): Keyboard => [
  [
    { text: "I can help", data: `acc:${r.id}` },
    { text: "Not possible", data: `dec:${r.id}` },
  ],
  ...detailsLink(token),
];

function assignedText(r: RequestRow) {
  return (
    `<b>You are helping on ${r.code}</b>\n\n` +
    `Contact: <b>${e(prettyPhone(r.phone))}</b>\nArea: ${e(r.area)}\nNeed: ${e(r.text)}\n\n` +
    `Please call them now. Tap the button when you are done.\n\n` +
    `💬 You can also chat: anything you type in this chat goes to them, and their replies come here.`
  );
}

const heroLabel = (h: HeroRow) => `${h.nickname} from ${h.area}`;

/* ------------------------------------------------------------------ broadcast */

/** Alert one Hero, or alert them again: their earlier message is retired and the new one carries the buttons. */
export async function sendAlert(r: RequestRow, h: HeroRow): Promise<void> {
  const old = db().prepare("SELECT chat_id, message_id, token FROM notifications WHERE request_id = ? AND hero_id = ?").get(r.id, h.id) as
    | { chat_id: string; message_id: number; token: string | null }
    | undefined;
  const token = old?.token ?? crypto.randomBytes(16).toString("base64url");
  const id = await sendMessage(h.chat_id!, (old ? "<b>Still waiting for a Hero</b>\n\n" : "") + alertText(r), alertButtons(r, token));
  db()
    .prepare(
      `INSERT INTO notifications (request_id, hero_id, chat_id, message_id, token, sent_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(request_id, hero_id) DO UPDATE SET chat_id = excluded.chat_id, message_id = excluded.message_id,
         token = excluded.token, sent_at = excluded.sent_at, seen_at = NULL, active_at = NULL`,
    )
    .run(r.id, h.id, h.chat_id, id, token, now());
  db().prepare("DELETE FROM declines WHERE request_id = ? AND hero_id = ?").run(r.id, h.id);
  if (old) await editMessage(old.chat_id, old.message_id, `${alertText(r)}\n\nSent again below.`).catch(() => {});
}

/** Send a new request to the Heroes of that island or resort (only those who have linked Telegram). */
export async function broadcastRequest(r: RequestRow): Promise<number> {
  const heroes = (db().prepare("SELECT * FROM heroes WHERE chat_id IS NOT NULL AND paused_at IS NULL AND area IN (SELECT value FROM json_each(?))").all(JSON.stringify(alertAreas(r.area))) as HeroRow[])
    // with a real bot, skip simulator / sample Heroes — Telegram can't reach them
    .filter((h) => telegramIsSimulated() || isRealChat(h.chat_id!));
  let sent = 0;
  await Promise.all(
    heroes.map(async (h) => {
      try {
        await sendAlert(r, h);
        sent++;
      } catch (err) {
        console.warn(`alert to hero ${h.id} failed`, err);
      }
    }),
  );
  void alertAdmins(r, sent).catch((err) => console.warn("admin alerts failed", err));
  return sent;
}

type Notification = { request_id: number; hero_id: number; chat_id: string; message_id: number };
const notificationsFor = (requestId: number) =>
  db().prepare("SELECT * FROM notifications WHERE request_id = ?").all(requestId) as Notification[];

/* ------------------------------------------------------------------ actions */

export async function acceptRequest(heroId: number, requestId: number): Promise<string> {
  const hero = getHero(heroId)!;
  // Atomic claim: only the first Hero to tap wins.
  const claim = db()
    .prepare("UPDATE requests SET status = 'accepted', hero_id = ?, accepted_at = ? WHERE id = ? AND status = 'open'")
    .run(heroId, now(), requestId);
  const r = getRequest(requestId);
  if (!r) return "This request no longer exists.";
  if (claim.changes !== 1) {
    if (r.hero_id === heroId) return "You already accepted this one.";
    const winner = r.hero_id ? getHero(r.hero_id) : undefined;
    return winner ? `Already taken by ${heroLabel(winner)}.` : "This request is closed.";
  }

  for (const n of notificationsFor(requestId)) {
    if (n.hero_id === heroId) {
      await editMessage(n.chat_id, n.message_id, `${alertText(r)}\n\n<b>You accepted this.</b>`);
    } else {
      await editMessage(n.chat_id, n.message_id, `${alertText(r)}\n\nTaken by <b>${e(heroLabel(hero))}</b>. No action needed.`);
    }
  }
  await sendMessage(hero.chat_id!, assignedText(r), [[{ text: "Mark as done", data: `done:${r.id}` }]]);
  addMessage(r.id, "system", `${heroLabel(hero)} accepted your request and will call you soon. You can also chat here.`);
  void sendSms(
    r.phone,
    `IslandHero: ${hero.nickname} from ${hero.area} accepted your request ${r.code} and will call you soon. Chat with them: ${chatLink(chatToken(r))}`,
  );
  return "Thank you! The contact details are below.";
}

export async function declineRequest(heroId: number, requestId: number): Promise<string> {
  const r = getRequest(requestId);
  if (!r) return "This request no longer exists.";
  db().prepare("INSERT OR IGNORE INTO declines (request_id, hero_id) VALUES (?, ?)").run(requestId, heroId);
  const n = notificationsFor(requestId).find((x) => x.hero_id === heroId);
  if (n && r.status === "open") {
    await editMessage(n.chat_id, n.message_id, `${alertText(r)}\n\nYou said not possible. Thanks for letting us know.`);
  }
  return "No problem.";
}

export async function completeRequest(heroId: number, requestId: number): Promise<string> {
  const done = db()
    .prepare("UPDATE requests SET status = 'done', done_at = ?, outcome = 'hero', outcome_note = NULL WHERE id = ? AND hero_id = ? AND status = 'accepted'")
    .run(now(), requestId, heroId);
  const r = getRequest(requestId);
  if (!r) return "This request no longer exists.";
  if (done.changes !== 1) return r.status === "done" ? "Already marked as done." : "Only the Hero helping can close this.";
  const hero = getHero(heroId)!;
  for (const n of notificationsFor(requestId)) {
    const tail = n.hero_id === heroId ? "<b>You completed this. Thank you, Hero.</b>" : `Completed by <b>${e(heroLabel(hero))}</b>.`;
    await editMessage(n.chat_id, n.message_id, `${alertText(r)}\n\n${tail}`);
  }
  addMessage(r.id, "system", `${hero.nickname} marked this request as done. Thank you for using IslandHero.`);
  void sendSms(r.phone, `IslandHero: your request ${r.code} is marked as completed. We hope you are okay.`);
  return "Marked as done. Thank you!";
}

/* ------------------------------------------------------------------ updates */

export type TgUpdate = {
  update_id?: number;
  message?: { chat: { id: number | string; type?: string }; text?: string; from?: { id?: number | string; first_name?: string; last_name?: string; username?: string }; reply_to_message?: { message_id: number } };
  callback_query?: { id: string; data?: string; from: { id: number | string }; message?: { message_id?: number; chat: { id: number | string } } };
};

/** Handle one Telegram update (from the webhook, the poller or the simulator). Returns the short reply text, if any. */
export async function handleUpdate(u: TgUpdate): Promise<string | undefined> {
  if (u.message?.text) {
    const chatId = String(u.message.chat.id);
    const text = u.message.text.trim();
    const from = u.message.from;
    // in a private chat the chat is the person; both must say so
    const isPrivate = from?.id != null && String(from.id) === chatId && (u.message.chat.type ?? "private") === "private";
    if (await adminCommand(chatId, text, isPrivate, from?.username ? `@${from.username}` : [from?.first_name, from?.last_name].filter(Boolean).join(" "))) return;
    const m = /^\/start(?:\s+hero_([A-Za-z0-9_-]+))?/.exec(text);
    if (m && m[1]) {
      const hero = db().prepare("SELECT * FROM heroes WHERE start_token = ?").get(m[1]) as HeroRow | undefined;
      if (!hero || hero.removed_at) {
        await sendMessage(chatId, hero ? "You are no longer an IslandHero Hero. If you think this is a mistake, please contact the IslandHero team." : "This link is not valid any more. Please join again on the IslandHero website.");
        return;
      }
      const link = db().transaction(() => {
        db().prepare("UPDATE heroes SET chat_id = NULL WHERE chat_id = ? AND id != ?").run(chatId, hero.id);
        db().prepare("UPDATE heroes SET chat_id = ?, linked_at = ? WHERE id = ?").run(chatId, now(), hero.id);
      });
      link();
      await sendMessage(
        chatId,
        `Welcome to IslandHero, <b>${e(hero.nickname)}</b>. You are now a Hero for ${e(hero.area)}.\n\n` +
          `When someone asks for help you will get a message here with two buttons: <b>I can help</b> or <b>Not possible</b>.`,
      );
      // Catch up on requests from their island that are still waiting for someone
      const open = db().prepare("SELECT * FROM requests WHERE status = 'open' AND area IN (SELECT value FROM json_each(?)) ORDER BY created_at DESC LIMIT 5").all(JSON.stringify(alertAreas(hero.area))) as RequestRow[];
      const linked = getHero(hero.id)!;
      for (const r of open.reverse()) await sendAlert(r, linked);
      return;
    }
    // a Hero typing while helping someone: the message goes to that person's chat page, unless it is a reply to
    // something the team wrote. Otherwise it goes to the team. A reply to a group message goes to that group.
    const sender = db().prepare("SELECT * FROM heroes WHERE chat_id = ?").get(chatId) as HeroRow | undefined;
    if (sender && !text.startsWith("/")) {
      const active = activeRequestFor(sender.id);
      const replyTo = u.message.reply_to_message?.message_id;
      const group = replyTo ? groupOf(sender.id, replyTo) : undefined;
      if (group !== undefined) {
        await heroPost(sender, group, text);
        return;
      }
      if (active && !(replyTo && isFromTeam(sender.id, replyTo))) {
        addMessage(active.id, "hero", text.slice(0, 1000));
        return;
      }
      await heroToTeam(sender, text);
      return;
    }
    const site = process.env.APP_URL || "the IslandHero website";
    await sendMessage(chatId, `Hi! To become a Hero, join on ${e(site)} and scan the QR code you get there.`);
    return;
  }

  const cq = u.callback_query;
  if (cq?.data) {
    const chatId = String(cq.message?.chat.id ?? cq.from.id);
    const hero = db().prepare("SELECT * FROM heroes WHERE chat_id = ?").get(chatId) as HeroRow | undefined;
    let reply = "Please join as a Hero on the website first.";
    if (cq.data === "alerts:0" && String(cq.from.id) === chatId) reply = toggleAlerts(chatId);
    const [action, idStr] = cq.data.split(":");
    const id = Number(idStr);
    if (hero && Number.isInteger(id)) {
      if (action === "acc") reply = await acceptRequest(hero.id, id);
      else if (action === "mute") reply = toggleMute(hero.id);
      else if (action === "dec") reply = await declineRequest(hero.id, id);
      else if (action === "done") {
        reply = await completeRequest(hero.id, id);
        const r = getRequest(id);
        if (r?.status === "done" && cq.message?.message_id)
          await editMessage(chatId, cq.message.message_id, `${assignedText(r)}\n\n<b>Completed. Thank you, Hero.</b>`);
      }
    }
    await answerCallback(cq.id, reply);
    return reply;
  }
}

/* ------------------------------------------------------------------ admin */

export type AdminStatus = "open" | "accepted" | "done" | "cancelled";

/** Move a request on the admin board. Keeps Telegram alerts, the chat and the timestamps in step. */
export async function adminSetStatus(requestId: number, status: AdminStatus, why?: string): Promise<RequestRow> {
  const r = getRequest(requestId);
  if (!r) throw new Error("not found");
  if (r.removed_at) throw new Error("This request was removed. Restore it first.");
  if (r.status === status) return r;
  const hero = r.hero_id ? getHero(r.hero_id) : undefined;
  if (status === "accepted" && !hero) throw new Error("Only a request that a Hero accepted can be in progress. Reopen it instead.");

  if (status === "open") {
    db().prepare("UPDATE requests SET status = 'open', hero_id = NULL, accepted_at = NULL, done_at = NULL, archived_at = NULL, relay_started_at = NULL, relay_next_at = NULL, outcome = NULL, outcome_note = NULL WHERE id = ?").run(r.id);
    db().prepare("DELETE FROM declines WHERE request_id = ?").run(r.id);
    addMessage(r.id, "system", "IslandHero reopened this request. We are finding another Hero.");
    if (hero?.chat_id) await sendMessage(hero.chat_id, `${e(r.code)} was reopened by IslandHero and is no longer assigned to you.`).catch(() => {});
    const fresh = getRequest(r.id)!;
    db().prepare("DELETE FROM notifications WHERE request_id = ?").run(r.id);
    await broadcastRequest(fresh);
    return fresh;
  }
  if (status === "accepted") {
    db().prepare("UPDATE requests SET status = 'accepted', done_at = NULL, archived_at = NULL, outcome = NULL, outcome_note = NULL WHERE id = ?").run(r.id);
    addMessage(r.id, "system", "IslandHero moved this request back to in progress.");
    return getRequest(r.id)!;
  }
  db().prepare("UPDATE requests SET status = ?, done_at = ?, outcome = NULL, outcome_note = NULL WHERE id = ?").run(status, now(), r.id);
  const fresh = getRequest(r.id)!;
  const tail = status === "done" ? "Completed." : "Closed by IslandHero.";
  for (const n of notificationsFor(r.id)) await editMessage(n.chat_id, n.message_id, `${alertText(fresh)}\n\n<b>${tail}</b>`).catch(() => {});
  addMessage(r.id, "system", `IslandHero ${status === "done" ? "marked this request as done" : "closed this request"}${why ? `: ${why}` : ""}.`);
  return fresh;
}

/**
 * Take a bad request off the public site. It is closed, and its words disappear from the alerts already in Heroes'
 * Telegram. Admins can still see it, so it can be restored or (by a super admin) deleted for good.
 */
export async function removeRequest(requestId: number): Promise<void> {
  const r = getRequest(requestId);
  if (!r || r.removed_at) return;
  const live = r.status === "open" || r.status === "accepted";
  db()
    .prepare(`UPDATE requests SET removed_at = ?, relay_next_at = NULL${live ? ", status = 'cancelled', done_at = ?" : ""} WHERE id = ?`)
    .run(...(live ? [now(), now(), r.id] : [now(), r.id]));
  if (live) addMessage(r.id, "system", "IslandHero closed this request.");
  const hero = r.status === "accepted" && r.hero_id ? getHero(r.hero_id) : undefined;
  if (hero?.chat_id)
    await sendMessage(hero.chat_id, `<b>${e(r.code)} was removed by the IslandHero team.</b> You don't need to help with it any more.`).catch((err) => console.warn("removal notice failed", err));
  for (const n of notificationsFor(r.id)) await editMessage(n.chat_id, n.message_id, `<b>${e(r.code)}</b> was removed by the IslandHero team. No action needed.`).catch(() => {});
}

/** Back on the public site, as a closed request. */
export function restoreRequest(requestId: number): void {
  db().prepare("UPDATE requests SET removed_at = NULL WHERE id = ?").run(requestId);
}

/** Gone for good, with its chat. Only once it has been removed. */
export function deleteRequest(requestId: number): boolean {
  return db().transaction(() => {
    if (!db().prepare("SELECT 1 FROM requests WHERE id = ? AND removed_at IS NOT NULL").get(requestId)) return false;
    for (const t of ["messages", "notifications", "declines"]) db().prepare(`DELETE FROM ${t} WHERE request_id = ?`).run(requestId);
    return db().prepare("DELETE FROM requests WHERE id = ?").run(requestId).changes > 0;
  })();
}
