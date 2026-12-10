import { spendLogin } from "@/lib/admin-telegram";
import { startSession } from "@/lib/session";
import { jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Use up a sign-in link from the bot: {token}. */
export async function POST(req: Request) {
  try {
    const { token } = (await req.json()) as { token?: string };
    const id = spendLogin(String(token ?? ""));
    await startSession(id);
    console.log(`[admin] ${id} signed in with Telegram`);
    return Response.json({ ok: true });
  } catch (e) {
    return jsonError(e);
  }
}
