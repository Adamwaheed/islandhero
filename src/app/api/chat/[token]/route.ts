import { db, now } from "@/lib/db";
import { addMessage, chatData, chatIsOpen, relayToHero, requestByToken } from "@/lib/chat";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The chat page's data. The unguessable token in the texted link is the requester's key. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const r = requestByToken((await params).token);
    if (!r) throw new HttpError(404, "This chat link is not valid.");
    return Response.json(chatData(r));
  } catch (e) {
    return jsonError(e);
  }
}

/** The requester sends a message: {body}. It is stored, pushed to the page, and sent to the Hero (if there is one) on Telegram. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const r = requestByToken((await params).token);
    if (!r) throw new HttpError(404, "This chat link is not valid.");
    if (!chatIsOpen(r)) throw new HttpError(409, "The chat is read-only right now.");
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
