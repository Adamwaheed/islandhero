import { activeAlert } from "./alert";
import { db, getHero, getRequest, now, type HeroRow, type RequestRow } from "./db";
import { ROLE_WORD } from "./heroes";
import { sendSmsSafe as sendSms } from "./sms";
import { answerCallback, editMessage, isRealChat, sendMessage, telegramIsSimulated, type Keyboard } from "./telegram";
import { urgencyRank } from "./details";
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

const alertButtons = (r: RequestRow): Keyboard => [
  [
    { text: "I can help", data: `acc:${r.id}` },
    { text: "Not possible", data: `dec:${r.id}` },
  ],
];

function assignedText(r: RequestRow) {
  return (
    `<b>You are helping on ${r.code}</b>\n\n` +
    `Contact: <b>${e(prettyPhone(r.phone))}</b>\nArea: ${e(r.area)}\n` +
    (r.place ? `House or landmark: <b>${e(r.place)}</b>\n` : "") +
    withLine(r) +
    `Need: ${e(r.text)}\n\n` +
    `Please call them now. Tap the button when you are done.`
  );
}

const heroLabel = (h: HeroRow) => `${h.nickname} from ${h.area}${h.role ? ` (${ROLE_WORD[h.role] ?? h.role}, self-declared)` : ""}`;

/* ------------------------------------------------------------------ who gets an alert */

const linkedHeroes = () =>
  (db().prepare("SELECT * FROM heroes WHERE chat_id IS NOT NULL").all() as HeroRow[])
    // with a real bot, skip simulator / sample Heroes — Telegram can't reach them
    .filter((h) => telegramIsSimulated() || isRealChat(h.chat_id!));

/**
 * Who should get this request now:
 * - red warning (or a request still held from one): phone helpers only; in-person Heroes get it when it eases
 * - "Someone to talk to": phone helpers (everyone, if there are no phone helpers yet)
 * - "Story for a child": story tellers, else other phone helpers, else everyone
 * - otherwise: every Hero
 */
export function recipients(r: RequestRow, heroes = linkedHeroes()): HeroRow[] {
  const phone = heroes.filter((h) => h.by_phone);
  if (r.storm === 1) return phone;
  if (r.category === TALK && phone.length) return phone;
  if (r.category === STORY) {
    const tellers = phone.filter((h) => h.role === "storyteller");
    if (tellers.length) return tellers;
    if (phone.length) return phone;
  }
  return heroes;
}

async function alertHero(r: RequestRow, h: HeroRow, extra = "") {
  const id = await sendMessage(h.chat_id!, extra ? `${extra}\n${alertText(r, h)}` : alertText(r, h), alertButtons(r));
  db().prepare("INSERT OR REPLACE INTO notifications (request_id, hero_id, chat_id, message_id) VALUES (?, ?, ?, ?)").run(r.id, h.id, h.chat_id, id);
}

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

/** Send a new request to the Heroes who should get it (see recipients). Marks it as held during a red warning. */
export async function broadcastRequest(r: RequestRow): Promise<number> {
  if (isRed()) {
    db().prepare("UPDATE requests SET storm = 1 WHERE id = ?").run(r.id);
    r = { ...r, storm: 1 };
  }
  let sent = 0;
  await Promise.all(
    recipients(r).map(async (h) => {
      try {
        await alertHero(r, h);
        sent++;
      } catch (err) {
        console.warn(`alert to hero ${h.id} failed`, err);
      }
    }),
  );
  return sent;
}

/**
 * After a red warning drops: send held requests to the in-person Heroes who haven't had them,
 * marked "the storm has eased". Called by the escalation timer (lib/escalation.ts).
 */
export async function releaseHeld(): Promise<number> {
  if (isRed()) return 0;
  const held = db().prepare("SELECT * FROM requests WHERE storm = 1").all() as RequestRow[];
  let sent = 0;
  for (const req of held) {
    db().prepare("UPDATE requests SET storm = 2 WHERE id = ?").run(req.id);
    if (req.status !== "open") continue;
    const r = { ...req, storm: 2 };
    const already = new Set((db().prepare("SELECT hero_id FROM notifications WHERE request_id = ? UNION SELECT hero_id FROM declines WHERE request_id = ?").all(r.id, r.id) as { hero_id: number }[]).map((x) => x.hero_id));
    for (const h of recipients(r).filter((h) => !already.has(h.id))) {
      try { await alertHero(r, h); sent++; } catch (err) { console.warn(`release to hero ${h.id} failed`, err); }
    }
  }
  return sent;
}

/** "Still waiting" reminder to the Heroes who got this request and haven't said no. Returns how many were sent. */
export async function remindHeroes(r: RequestRow, waitedMin: number): Promise<number> {
  const declined = new Set((db().prepare("SELECT hero_id FROM declines WHERE request_id = ?").all(r.id) as { hero_id: number }[]).map((x) => x.hero_id));
  let sent = 0;
  for (const n of notificationsFor(r.id).filter((n) => !declined.has(n.hero_id))) {
    try {
      await sendMessage(n.chat_id, `⏰ <b>Still waiting for a Hero</b> — ${e(r.code)}, ${waitedMin} min, ${e(r.area)}\n\n${e(r.text)}`, alertButtons(r));
      sent++;
    } catch (err) {
      console.warn(`reminder to hero ${n.hero_id} failed`, err);
    }
  }
  return sent;
}

/* ------------------------------------------------------------------ council actions (from the dashboard) */

/** Send a request to one chosen Hero (who hasn't said no). Returns false if the Hero can't be reached. */
export async function councilSendToHero(r: RequestRow, heroId: number, council: string): Promise<boolean> {
  const h = getHero(heroId);
  if (!h?.chat_id || r.status !== "open") return false;
  db().prepare("DELETE FROM declines WHERE request_id = ? AND hero_id = ?").run(r.id, h.id);
  await alertHero(r, h, `📣 <b>${e(council)} asks you to help with this request.</b>`);
  return true;
}

/** Put an accepted request back to open (e.g. the Hero couldn't make it) and alert Heroes again. */
export async function councilReopen(r: RequestRow, council: string): Promise<number> {
  const hero = r.hero_id ? getHero(r.hero_id) : undefined;
  db().prepare("UPDATE requests SET status = 'open', hero_id = NULL, accepted_at = NULL WHERE id = ?").run(r.id);
  db().prepare("DELETE FROM declines WHERE request_id = ?").run(r.id);
  if (hero?.chat_id) await sendMessage(hero.chat_id, `ℹ️ ${e(council)} put <b>${e(r.code)}</b> back to open, so other Heroes can help. Thank you.`);
  const fresh = getRequest(r.id)!;
  let sent = 0;
  for (const h of recipients(fresh)) {
    try { await alertHero(fresh, h, "🔁 <b>Open again — still needs a Hero.</b>"); sent++; } catch (err) { console.warn(`reopen alert to hero ${h.id} failed`, err); }
  }
  return sent;
}

/** Close a request from the dashboard: done, or a duplicate of another request. */
export async function councilClose(r: RequestRow, council: string, duplicateOf?: string) {
  if (duplicateOf) db().prepare("UPDATE requests SET status = 'cancelled', merged_into = ?, done_at = ? WHERE id = ?").run(duplicateOf, now(), r.id);
  else db().prepare("UPDATE requests SET status = 'done', done_at = ? WHERE id = ?").run(now(), r.id);
  const tail = duplicateOf ? `Closed by ${e(council)}: same as <b>${e(duplicateOf)}</b>.` : `Closed by ${e(council)}.`;
  for (const n of notificationsFor(r.id)) await editMessage(n.chat_id, n.message_id, `${alertText(r, getHero(n.hero_id))}\n\n${tail}`).catch(() => {});
  await sendSms(r.phone, duplicateOf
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
      await editMessage(n.chat_id, n.message_id, `${alertText(r, getHero(n.hero_id))}\n\n<b>You accepted this.</b>`);
    } else {
      await editMessage(n.chat_id, n.message_id, `${alertText(r, getHero(n.hero_id))}\n\nTaken by <b>${e(heroLabel(hero))}</b>. No action needed.`);
    }
  }
  await sendMessage(hero.chat_id!, assignedText(r), [[{ text: "Mark as done", data: `done:${r.id}` }]]);
  await sendSms(r.phone, `IslandHero: ${heroLabel(hero)} accepted your request ${r.code} and will call you soon.`);
  return "Thank you! The contact details are below.";
}

export async function declineRequest(heroId: number, requestId: number): Promise<string> {
  const r = getRequest(requestId);
  if (!r) return "This request no longer exists.";
  db().prepare("INSERT OR IGNORE INTO declines (request_id, hero_id) VALUES (?, ?)").run(requestId, heroId);
  const n = notificationsFor(requestId).find((x) => x.hero_id === heroId);
  if (n && r.status === "open") {
    await editMessage(n.chat_id, n.message_id, `${alertText(r, getHero(heroId))}\n\nYou said not possible. Thanks for letting us know.`);
  }
  return "No problem.";
}

export async function completeRequest(heroId: number, requestId: number): Promise<string> {
  const done = db()
    .prepare("UPDATE requests SET status = 'done', done_at = ? WHERE id = ? AND hero_id = ? AND status = 'accepted'")
    .run(now(), requestId, heroId);
  const r = getRequest(requestId);
  if (!r) return "This request no longer exists.";
  if (done.changes !== 1) return r.status === "done" ? "Already marked as done." : "Only the Hero helping can close this.";
  const hero = getHero(heroId)!;
  for (const n of notificationsFor(requestId)) {
    const tail = n.hero_id === heroId ? "<b>You completed this. Thank you, Hero.</b>" : `Completed by <b>${e(heroLabel(hero))}</b>.`;
    await editMessage(n.chat_id, n.message_id, `${alertText(r, getHero(n.hero_id))}\n\n${tail}`);
  }
  await sendSms(r.phone, `IslandHero: your request ${r.code} is marked as completed. We hope you are okay.`);
  return "Marked as done. Thank you!";
}

/* ------------------------------------------------------------------ updates */

export type TgUpdate = {
  update_id?: number;
  message?: { chat: { id: number | string }; text?: string; from?: { first_name?: string } };
  callback_query?: { id: string; data?: string; from: { id: number | string }; message?: { message_id?: number; chat: { id: number | string } } };
};

/** Handle one Telegram update (from the webhook, the poller or the simulator). Returns the short reply text, if any. */
export async function handleUpdate(u: TgUpdate): Promise<string | undefined> {
  if (u.message?.text) {
    const chatId = String(u.message.chat.id);
    const text = u.message.text.trim();
    // a council coordinator linking Telegram for unanswered requests (QR on the council dashboard)
    const cm = /^\/start\s+council_([A-Za-z0-9_-]+)/.exec(text);
    if (cm) {
      const member = db().prepare("SELECT m.*, c.name AS council FROM council_members m JOIN councils c ON c.id = m.council_id WHERE m.start_token = ?").get(cm[1]) as { council_id: number; phone: string; name: string; council: string } | undefined;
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
      if (!hero) {
        await sendMessage(chatId, "This link is not valid any more. Please join again on the IslandHero website.");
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
          `When someone asks for help you will get a message here with two buttons: <b>I can help</b> or <b>Not possible</b>.\n\n` +
          helpWays(hero),
      );
      // Catch up on requests still waiting for someone (only those this Hero should get now)
      // most urgent last, so it ends up at the bottom of the chat where the Hero looks first
      const linked = { ...hero, chat_id: chatId };
      const open = (db().prepare("SELECT * FROM requests WHERE status = 'open' ORDER BY created_at DESC LIMIT 5").all() as RequestRow[])
        .filter((r) => recipients(r, [linked]).length)
        .sort((a, b) => urgencyRank(b.urgency) - urgencyRank(a.urgency) || a.created_at - b.created_at);
      for (const r of open) await alertHero(r, linked);
      return;
    }
    // Change how this Hero helps: /phone and /inperson switch each on or off; /status shows both
    const me = db().prepare("SELECT * FROM heroes WHERE chat_id = ?").get(chatId) as HeroRow | undefined;
    const cmd = /^\/(phone|inperson|status)\b/.exec(text)?.[1];
    if (me && cmd) {
      if (cmd !== "status") {
        const col = cmd === "phone" ? "by_phone" : "in_person";
        const next = { ...me, [col]: me[col] ? 0 : 1 };
        if (!next.by_phone && !next.in_person) {
          await sendMessage(chatId, "You need at least one way to help. To stop all alerts, block or stop this bot.");
          return;
        }
        db().prepare(`UPDATE heroes SET ${col} = ? WHERE id = ?`).run(next[col], me.id);
        await sendMessage(chatId, `Saved.\n\n${helpWays(next)}`);
        return;
      }
      await sendMessage(chatId, helpWays(me));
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
    const [action, idStr] = cq.data.split(":");
    const id = Number(idStr);
    if (hero && Number.isInteger(id)) {
      if (action === "acc") reply = await acceptRequest(hero.id, id);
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
