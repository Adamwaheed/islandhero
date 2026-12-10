import { requireAdmin } from "@/lib/admin";
import { heroDetail } from "@/lib/hero-detail";
import { editHero, pauseHero, removeHero, restoreHero } from "@/lib/hero-manage";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** {action}: "save" with {nickname, area}, "pause", "resume", "remove" or "restore". */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const id = Number((await params).id);
    const { action, nickname, area } = (await req.json()) as { action?: string; nickname?: string; area?: string };
    if (action === "save") editHero(id, String(nickname ?? ""), String(area ?? ""));
    else if (action === "pause" || action === "resume") pauseHero(id, action === "pause");
    else if (action === "remove") removeHero(id);
    else if (action === "restore") restoreHero(id);
    else throw new HttpError(400, "Unknown action.");
    console.log(`[admin] ${admin} ${action} hero ${id}`);
    return Response.json(heroDetail(id));
  } catch (e) {
    return jsonError(e);
  }
}
