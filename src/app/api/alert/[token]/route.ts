import { acceptRequest, declineRequest } from "@/lib/bot";
import { alertByToken, alertState, markViewing } from "@/lib/dispatch";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The Hero's page calls this every few seconds while it is open ({}), which is how admins see who is looking,
 * and with {answer: "accept" | "decline"} when a button is pressed. The token in their Telegram link is the key.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const a = alertByToken(token);
    if (!a) throw new HttpError(404, "This link is not valid any more.");
    const { answer } = (await req.json().catch(() => ({}))) as { answer?: string };
    markViewing(token);
    let message: string | undefined;
    if (answer === "accept") {
      if (!a.hero.chat_id) throw new HttpError(409, "Please connect Telegram again from the IslandHero website first.");
      message = await acceptRequest(a.heroId, a.requestId);
    } else if (answer === "decline") message = await declineRequest(a.heroId, a.requestId);
    return Response.json({ ...alertState(alertByToken(token) ?? a), message });
  } catch (e) {
    return jsonError(e);
  }
}
