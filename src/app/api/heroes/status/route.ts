import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The join page polls this until the Hero has pressed Start in Telegram. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") || "";
  const h = db().prepare("SELECT id, chat_id FROM heroes WHERE start_token = ?").get(token) as
    | { id: number; chat_id: string | null }
    | undefined;
  if (!h) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ heroId: h.id, linked: !!h.chat_id });
}
