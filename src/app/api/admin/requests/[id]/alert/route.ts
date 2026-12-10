import { requireAdmin } from "@/lib/admin";
import { adminDetail, alertHero, startRelay, stopRelay } from "@/lib/dispatch";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Alert one Hero: {heroId}. Ask Heroes one after another: {relay: "start" | "stop"}. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const id = Number((await params).id);
    if (!Number.isInteger(id)) throw new HttpError(404, "Request not found.");
    const { heroId, relay } = (await req.json()) as { heroId?: number; relay?: string };
    if (relay === "start") await startRelay(id);
    else if (relay === "stop") stopRelay(id);
    else if (Number.isInteger(heroId)) await alertHero(id, heroId!);
    else throw new HttpError(400, "Choose a Hero.");
    console.log(`[admin] ${admin} ${relay ? `${relay} one-by-one for` : `alerted hero ${heroId} about`} request ${id}`);
    return Response.json(adminDetail(id));
  } catch (e) {
    return jsonError(e);
  }
}
