import { db, getHero, getRequest, now, type HeroRow, type RequestRow } from "./db";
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

/** Sent to every Hero. No phone number and no house or landmark: those go only to the Hero who accepts. */
function alertText(r: RequestRow) {
  const urgency = r.urgency && URGENCY_LINE[r.urgency] ? `${URGENCY_LINE[r.urgency]}\n` : "";
  return `<b>New help request ${r.code}</b>\n${urgency}${e(r.category)} · ${e(r.area)} · ${time(r.created_at)}\n${withLine(r)}\n${e(r.text)}`;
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

const heroLabel = (h: HeroRow) => `${h.nickname} from ${h.area}`;

/* ------------------------------------------------------------------ broadcast */

/** Send a new request to every Hero who has linked Telegram. */
export async function broadcastRequest(r: RequestRow): Promise<number> {
  const heroes = (db().prepare("SELECT * FROM heroes WHERE chat_id IS NOT NULL").all() as HeroRow[])
    // with a real bot, skip simulator / sample Heroes — Telegram can't reach them
    .filter((h) => telegramIsSimulated() || isRealChat(h.chat_id!));
  const save = db().prepare(
    "INSERT OR REPLACE INTO notifications (request_id, hero_id, chat_id, message_id) VALUES (?, ?, ?, ?)",
  );
  let sent = 0;
  await Promise.all(
    heroes.map(async (h) => {
      try {
        const id = await sendMessage(h.chat_id!, alertText(r), alertButtons(r));
        save.run(r.id, h.id, h.chat_id, id);
        sent++;
      } catch (err) {
        console.warn(`alert to hero ${h.id} failed`, err);
      }
    }),
  );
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
  await sendSms(r.phone, `IslandHero: ${hero.nickname} from ${hero.area} accepted your request ${r.code} and will call you soon.`);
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
    .prepare("UPDATE requests SET status = 'done', done_at = ? WHERE id = ? AND hero_id = ? AND status = 'accepted'")
    .run(now(), requestId, heroId);
  const r = getRequest(requestId);
  if (!r) return "This request no longer exists.";
  if (done.changes !== 1) return r.status === "done" ? "Already marked as done." : "Only the Hero helping can close this.";
  const hero = getHero(heroId)!;
  for (const n of notificationsFor(requestId)) {
    const tail = n.hero_id === heroId ? "<b>You completed this. Thank you, Hero.</b>" : `Completed by <b>${e(heroLabel(hero))}</b>.`;
    await editMessage(n.chat_id, n.message_id, `${alertText(r)}\n\n${tail}`);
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
          `When someone asks for help you will get a message here with two buttons: <b>I can help</b> or <b>Not possible</b>.`,
      );
      // Catch up on requests still waiting for someone
      // most urgent last, so it ends up at the bottom of the chat where the Hero looks first
      const open = (db().prepare("SELECT * FROM requests WHERE status = 'open' ORDER BY created_at DESC LIMIT 5").all() as RequestRow[])
        .sort((a, b) => urgencyRank(b.urgency) - urgencyRank(a.urgency) || a.created_at - b.created_at);
      const save = db().prepare("INSERT OR REPLACE INTO notifications (request_id, hero_id, chat_id, message_id) VALUES (?, ?, ?, ?)");
      for (const r of open) save.run(r.id, hero.id, chatId, await sendMessage(chatId, alertText(r), alertButtons(r)));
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
