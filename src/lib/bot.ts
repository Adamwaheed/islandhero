import crypto from "node:crypto";
import { adminCommand, alertAdmins, toggleAlerts } from "./admin-telegram";
import { activeAlert } from "./alert";
import { alertAreas } from "./areas";
import { leaveBlocker, leaveHero } from "./hero-manage";
import { db, getHero, getRequest, now, type HeroRow, type RequestRow } from "./db";
import { sendSmsSafe as sendSms } from "./sms"; // never throws; not awaited, so a slow gateway doesn't hold up Telegram
import { activeRequestFor, addMessage, chatLink, chatToken } from "./chat";
import { urgencyRank } from "./details";
import { groupOf, heroPost, toggleMute } from "./groups";
import { ROLE_WORD } from "./heroes";
import { heroToTeam, isFromTeam } from "./hero-chat";
import { OUTCOMES } from "./outcomes";
import { answerCallback, editMessage, isRealChat, sendMessage, telegramIsSimulated, type Keyboard } from "./telegram";
import { escapeHtml as e, prettyPhone } from "./util";

/* ------------------------------------------------------------------ messages */

const time = (t: number) =>
  new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Indian/Maldives" });

const URGENCY_LINE: Record<string, string> = {
  now: "🔴 <b>Needs help now</b>",
  hours: "🟠 <b>Within the next few hours</b>",
  today: "🟢 Today",
};
const NEED_WORDS: Record<string, string> = { children: "children", elderly: "older people", disabled: "someone disabled", unwell: "someone unwell" };
const withLine = (r: RequestRow) => {
  const words = (r.needs || "").split(",").filter(Boolean).map((n) => NEED_WORDS[n] ?? n);
  return words.length ? `With them: ${e(words.join(", "))}\n` : "";
};

export const TALK = "Someone to talk to";
export const STORY = "Story for a child";

/** A red weather warning is on: in-person Heroes stay inside, only phone helpers are alerted. */
export const isRed = () => activeAlert()?.level === "red";

/** Lines at the top of an alert that say what kind of help is wanted right now. */
function noteLine(r: RequestRow, hero?: HeroRow) {
  if (r.storm === 1 && hero?.by_phone) return "🔴 <b>Red warning: please don't go outside. Help by phone — call them now.</b>\n";
  if (r.storm === 2) return "🟢 <b>The storm has eased.</b> This request is still waiting for help.\n";
  if (r.category === TALK) return "💬 <b>They would like someone to talk to. Please call them.</b>\n";
  if (r.category === STORY) return "📖 <b>A child would like a story to stay calm. Please call them.</b>\n";
  return "";
}

/** Sent to every Hero. No phone number and no house or landmark: those go only to the Hero who accepts. */
function alertText(r: RequestRow, hero?: HeroRow) {
  const urgency = r.urgency && URGENCY_LINE[r.urgency] ? `${URGENCY_LINE[r.urgency]}\n` : "";
  return `<b>New help request ${r.code}</b>\n${noteLine(r, hero)}${urgency}${e(r.category)} · ${e(r.area)} · ${time(r.created_at)}\n${withLine(r)}\n${e(r.text)}`;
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
    `Contact: <b>${e(prettyPhone(r.phone))}</b>\nArea: ${e(r.area)}\n` +
    (r.place ? `House or landmark: <b>${e(r.place)}</b>\n` : "") +
    withLine(r) +
    `Need: ${e(r.text)}\n\n` +
    `Please call them now. Tap the button when you are done.\n\n` +
    `💬 You can also chat: anything you type in this chat goes to them, and their replies come here.`
  );
}

const heroLabel = (h: HeroRow) => `${h.nickname} from ${h.area}${h.role ? ` (${ROLE_WORD[h.role] ?? h.role}, self-declared)` : ""}`;

/** What this Hero has switched on, and the commands to change it. */
function helpWays(h: Pick<HeroRow, "in_person" | "by_phone">) {
  const on = (x: number) => (x ? "✅ on" : "❌ off");
  return (
    `🚶 In person: ${on(h.in_person)} — /inperson to switch\n` +
    `📞 By phone: ${on(h.by_phone)} — /phone to switch\n\n` +
    `Phone helpers can help anyone, from anywhere, and are the only Heroes alerted during a red weather warning.`
  );
}

/* ------------------------------------------------------------------ broadcast */

/** Alert one Hero, or alert them again: their earlier message is retired and the new one carries the buttons. */
export async function sendAlert(r: RequestRow, h: HeroRow, lead = ""): Promise<void> {
  const old = db().prepare("SELECT chat_id, message_id, token FROM notifications WHERE request_id = ? AND hero_id = ?").get(r.id, h.id) as
    | { chat_id: string; message_id: number; token: string | null }
    | undefined;
  const token = old?.token ?? crypto.randomBytes(16).toString("base64url");
  const id = await sendMessage(h.chat_id!, (lead ? `${lead}\n\n` : old ? "<b>Still waiting for a Hero</b>\n\n" : "") + alertText(r, h), alertButtons(r, token));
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

/**
 * Who should get this request now (with a real bot, only Heroes Telegram can reach; never paused ones):
 * - during a red warning, or held since one: phone helpers only, wherever they are; the rest get it when it eases
 * - "Someone to talk to": phone helpers; "Story for a child": story tellers, else other phone helpers
 * - otherwise, and when there are no phone helpers: the Heroes of that island or resort
 */
export function recipients(r: RequestRow): HeroRow[] {
  const all = (db().prepare("SELECT * FROM heroes WHERE chat_id IS NOT NULL AND paused_at IS NULL").all() as HeroRow[]).filter((h) => telegramIsSimulated() || isRealChat(h.chat_id!));
  const here = alertAreas(r.area);
  const local = all.filter((h) => here.includes(h.area));
  const inPerson = local.filter((h) => h.in_person);
  const phone = all.filter((h) => h.by_phone);
  if (r.storm === 1) return phone;
  if (r.category === TALK && phone.length) return phone;
  if (r.category === STORY && phone.length) {
    const tellers = phone.filter((h) => h.role === "storyteller");
    return tellers.length ? tellers : phone;
  }
  return inPerson.length ? inPerson : local;
}

/** Send a new request to the Heroes who should get it. During a red warning it is marked as held from the rest. */
export async function broadcastRequest(r: RequestRow): Promise<number> {
  if (isRed()) {
    db().prepare("UPDATE requests SET storm = 1 WHERE id = ?").run(r.id);
    r = { ...r, storm: 1 };
  }
  const heroes = recipients(r);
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

/**
 * After a red warning drops: send held requests to the Heroes who haven't had them, marked "the storm has eased".
 * Called by the escalation timer (lib/escalation.ts).
 */
export async function releaseHeld(): Promise<number> {
  if (isRed()) return 0;
  const held = db().prepare("SELECT * FROM requests WHERE storm = 1").all() as RequestRow[];
  let sent = 0;
  for (const req of held) {
    db().prepare("UPDATE requests SET storm = 2 WHERE id = ?").run(req.id);
    if (req.status !== "open" || req.removed_at) continue;
    const r = { ...req, storm: 2 };
    const already = new Set((db().prepare("SELECT hero_id FROM notifications WHERE request_id = ? UNION SELECT hero_id FROM declines WHERE request_id = ?").all(r.id, r.id) as { hero_id: number }[]).map((x) => x.hero_id));
    for (const h of recipients(r).filter((h) => !already.has(h.id))) {
      try { await sendAlert(r, h); sent++; } catch (err) { console.warn(`release to hero ${h.id} failed`, err); }
    }
  }
  return sent;
}

/** "Still waiting" to the Heroes who got this request and haven't said no. Not while an admin is asking them one by one. */
export async function remindHeroes(r: RequestRow): Promise<number> {
  if (r.relay_next_at != null) return 0;
  const declined = new Set((db().prepare("SELECT hero_id FROM declines WHERE request_id = ?").all(r.id) as { hero_id: number }[]).map((x) => x.hero_id));
  let sent = 0;
  for (const n of notificationsFor(r.id)) {
    const h = getHero(n.hero_id);
    if (!h?.chat_id || h.paused_at || declined.has(h.id)) continue;
    try { await sendAlert(r, h); sent++; } catch (err) { console.warn(`reminder to hero ${n.hero_id} failed`, err); }
  }
  return sent;
}

/* ------------------------------------------------------------------ council actions (from the dashboard) */

/** Send a request to one chosen Hero. Returns false if the Hero can't be reached. */
export async function councilSendToHero(r: RequestRow, heroId: number, council: string): Promise<boolean> {
  const h = getHero(heroId);
  if (!h?.chat_id || h.paused_at || r.status !== "open") return false;
  await sendAlert(r, h, `<b>${e(council)} asks you to help with this request.</b>`);
  return true;
}

/** Put an accepted request back to open (e.g. the Hero couldn't make it) and alert Heroes again. */
export const councilReopen = (r: RequestRow) => adminSetStatus(r.id, "open");

/** Close a request from the dashboard: done, or a duplicate of another request. */
export async function councilClose(r: RequestRow, council: string, duplicateOf?: string) {
  const outcome = duplicateOf ? "duplicate" : "council";
  await adminSetStatus(r.id, duplicateOf ? "cancelled" : "done", OUTCOMES[outcome].text);
  db().prepare("UPDATE requests SET outcome = ?, merged_into = ? WHERE id = ?").run(outcome, duplicateOf ?? null, r.id);
  void sendSms(r.phone, duplicateOf
    ? `IslandHero: your request ${r.code} is being handled together with ${duplicateOf}.`
    : `IslandHero: your request ${r.code} was marked as completed by ${council}. If you still need help, ask again.`);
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
    // a council coordinator linking Telegram for unanswered requests (QR on the council dashboard)
    const cm = /^\/start\s+council_([A-Za-z0-9_-]+)/.exec(text);
    if (cm) {
      const member = db().prepare("SELECT m.*, c.name AS council FROM council_members m JOIN councils c ON c.id = m.council_id WHERE m.start_token = ? AND c.status != 'rejected'").get(cm[1]) as { council_id: number; phone: string; name: string; council: string } | undefined;
      if (!member) {
        await sendMessage(chatId, "This link is not valid any more. Open the council dashboard on the IslandHero website and scan the new code.");
        return;
      }
      db().prepare("UPDATE council_members SET chat_id = ? WHERE council_id = ? AND phone = ?").run(chatId, member.council_id, member.phone);
      await sendMessage(chatId, `Welcome, <b>${e(member.name)}</b>. You will get requests on ${e(member.council)}'s places that no Hero has accepted in time, here in this chat.`);
      return;
    }
    const m = /^\/start(?:\s+hero_([A-Za-z0-9_-]+))?/.exec(text);
    if (m && m[1]) {
      const hero = db().prepare("SELECT * FROM heroes WHERE start_token = ?").get(m[1]) as HeroRow | undefined;
      if (!hero || hero.removed_at) {
        const site = process.env.APP_URL || "the IslandHero website";
        await sendMessage(
          chatId,
          hero?.left_at
            ? `You left IslandHero, so this link no longer works. To be a Hero again, join on ${e(site)}/hero and scan the new code.`
            : hero
              ? "You are no longer an IslandHero Hero. If you think this is a mistake, please contact the IslandHero team."
              : "This link is not valid any more. Please join again on the IslandHero website.",
        );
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
          `When someone asks for help you will get a message here with two buttons: <b>I can help</b> or <b>Not possible</b>.\n\n${helpWays(hero)}\n\n` +
          `To stop being a Hero at any time, send /stop.`,
      );
      // Catch up on requests still waiting that this Hero should get now, the most urgent last, so it ends up at
      // the bottom of the chat where they look first
      const linked = getHero(hero.id)!;
      const open = (db().prepare("SELECT * FROM requests WHERE status = 'open' ORDER BY created_at DESC LIMIT 100").all() as RequestRow[])
        .filter((r) => recipients(r).some((h) => h.id === linked.id)).slice(0, 5)
        .sort((a, b) => urgencyRank(b.urgency) - urgencyRank(a.urgency) || a.created_at - b.created_at);
      for (const r of open) await sendAlert(r, linked);
      return;
    }
    // Change how this Hero helps: /phone and /inperson switch each on or off; /status shows both
    const me = db().prepare("SELECT * FROM heroes WHERE chat_id = ?").get(chatId) as HeroRow | undefined;
    // Leave IslandHero: /stop, /remove, /leave, /unsubscribe, or just the word STOP, REMOVE or LEAVE. Asks first.
    if (me && /^(\/(stop|remove|leave|unsubscribe)(@\w+)?|stop|remove( me)?|leave|unsubscribe)$/i.test(text)) {
      const busy = leaveBlocker(me.id);
      if (busy) {
        await sendMessage(chatId, `You are helping on <b>${e(busy)}</b> right now. Tap <b>Mark as done</b> on it first (or tell the team you can't continue), then send /stop again.`);
        return;
      }
      await sendMessage(
        chatId,
        `<b>Stop being a Hero?</b>\n\nYou will get no more help requests, and your dot comes off the Heroes map. You can join again any time on the website.`,
        [[{ text: "Yes, remove me", data: "leave:1" }, { text: "No, keep me", data: "leave:0" }]],
      );
      return;
    }
    const cmd = /^\/(phone|inperson|status)\b/.exec(text)?.[1];
    if (me && cmd) {
      if (cmd !== "status") {
        const col = cmd === "phone" ? "by_phone" : "in_person";
        const next = { ...me, [col]: me[col] ? 0 : 1 };
        if (!next.by_phone && !next.in_person) {
          await sendMessage(chatId, "You need at least one way to help. To stop being a Hero, send /stop.");
          return;
        }
        db().prepare(`UPDATE heroes SET ${col} = ? WHERE id = ?`).run(next[col], me.id);
        await sendMessage(chatId, `Saved.\n\n${helpWays(next)}`);
        return;
      }
      await sendMessage(chatId, helpWays(me));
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
    if (hero && (cq.data === "leave:1" || cq.data === "leave:0") && String(cq.from.id) === chatId) {
      const msgId = cq.message?.message_id;
      if (cq.data === "leave:0") {
        reply = "Great, you are still a Hero.";
        if (msgId) await editMessage(chatId, msgId, "You are still a Hero. Thank you! 💙").catch(() => {});
      } else {
        const busy = leaveBlocker(hero.id);
        if (busy) reply = `You are helping on ${busy}. Mark it as done first.`;
        else {
          leaveHero(hero.id);
          const site = process.env.APP_URL || "the IslandHero website";
          reply = "You are no longer a Hero.";
          const bye = `Done. You are no longer an IslandHero Hero, and you won't get any more requests.\n\nThank you for helping your island. To join again, visit ${e(site)}/hero.`;
          if (msgId) await editMessage(chatId, msgId, bye).catch(() => sendMessage(chatId, bye));
          else await sendMessage(chatId, bye);
          console.log(`[hero] ${hero.id} (${hero.nickname}) left with /stop`);
        }
      }
      await answerCallback(cq.id, reply);
      return reply;
    }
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
