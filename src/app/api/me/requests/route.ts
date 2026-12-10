import { db } from "@/lib/db";
import { listRequestsByPhone } from "@/lib/queries";
import { sessionPhone } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in person's own requests, newest first. */
export async function GET() {
  const phone = await sessionPhone();
  if (!phone) return Response.json({ error: "Please sign in with your phone first." }, { status: 401 });
  // the owner also gets the chat link, once a Hero accepted or an admin started a chat
  const tokens = new Map(
    (db().prepare("SELECT code, chat_token, admin_chat_at FROM requests WHERE phone = ? AND chat_token IS NOT NULL").all(phone) as { code: string; chat_token: string; admin_chat_at: number | null }[]).map((t) => [t.code, t]),
  );
  return Response.json({ requests: listRequestsByPhone(phone).map((r) => ({ ...r, chatToken: tokens.get(r.code)?.chat_token ?? null, teamChat: tokens.get(r.code)?.admin_chat_at != null })) });
}
