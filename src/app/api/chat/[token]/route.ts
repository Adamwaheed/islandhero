import { db, getHero, now } from "@/lib/db";
import { addMessage, listMessages, relayToHero, requestByToken } from "@/lib/chat";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The chat page's data. The unguessable token in the texted link is the requester's key. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const r = requestByToken((await params).token);
    if (!r) throw new HttpError(404, "This chat link is not valid.");
    const hero = r.hero_id ? getHero(r.hero_id) : undefined;
    return Response.json({
      request: { code: r.code, text: r.text, area: r.area, category: r.category, status: r.status, createdAt: r.created_at },
      hero: hero ? { nickname: hero.nickname, area: hero.area } : null,
      messages: listMessages(r.id),
    });
  } catch (e) {
    return jsonError(e);
  }
}

/** The requester sends a message: {body}. It is stored, pushed to the page, and sent to the Hero on Telegram. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const r = requestByToken((await params).token);
    if (!r) throw new HttpError(404, "This chat link is not valid.");
    if (r.status !== "accepted") throw new HttpError(409, "This request is closed, so the chat is read-only now.");
    const body = String(((await req.json()) as { body?: string }).body || "").trim();
    if (!body) throw new HttpError(400, "Type a message first.");
    if (body.length > 1000) throw new HttpError(400, "Please keep messages under 1000 characters.");
    const recent = (db().prepare("SELECT COUNT(*) AS n FROM messages WHERE request_id = ? AND sender = 'requester' AND created_at > ?").get(r.id, now() - 60_000) as { n: number }).n;
    if (recent >= 20) throw new HttpError(429, "You are sending messages very fast. Please wait a moment.");
    const m = addMessage(r.id, "requester", body);
    await relayToHero(r, body).catch((err) => console.warn("relay to hero failed", err));
    return Response.json({ message: m });
  } catch (e) {
    return jsonError(e);
  }
}
