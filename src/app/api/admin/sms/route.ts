import { requireSuper } from "@/lib/admin";
import { checkSmsAudience, sendToAll, smsOverview } from "@/lib/sms-all";
import { jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** How many people ?audience=now|ever &area= would reach, and what was sent before. Super admins only. */
export async function GET(req: Request) {
  try {
    await requireSuper();
    const q = new URL(req.url).searchParams;
    const { audience, area } = checkSmsAudience(q.get("audience") ?? "now", q.get("area") ?? "");
    return Response.json(smsOverview(audience, area));
  } catch (e) {
    return jsonError(e);
  }
}

/** Text them: {audience, area, body, expect}. */
export async function POST(req: Request) {
  try {
    const owner = await requireSuper();
    const b = (await req.json()) as { audience?: string; area?: string; body?: string; expect?: number };
    const { audience, area } = checkSmsAudience(b.audience, b.area ?? "");
    sendToAll(audience, area, String(b.body ?? ""), Number(b.expect), owner);
    console.log(`[admin] ${owner} texted everyone (${audience}${area ? `, ${area}` : ""})`);
    return Response.json(smsOverview(audience, area));
  } catch (e) {
    return jsonError(e);
  }
}
