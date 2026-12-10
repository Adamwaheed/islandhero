import { adminRequests, finishedIds, requireAdmin, setArchived } from "@/lib/admin";
import { groupsUnread } from "@/lib/groups";
import { heroesUnread } from "@/lib/hero-chat";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every request, for the admin board. */
export async function GET() {
  try {
    await requireAdmin();
    return Response.json({ requests: adminRequests(), heroesUnread: heroesUnread(), groupsUnread: groupsUnread() });
  } catch (e) {
    return jsonError(e);
  }
}

/** Archive or restore: {ids, archived} for chosen requests, or {clear: "done" | "cancelled"} for a whole column. */
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = (await req.json()) as { ids?: number[]; archived?: boolean; clear?: "done" | "cancelled" };
    let changed: number;
    if (body.clear === "done" || body.clear === "cancelled") changed = setArchived(finishedIds(body.clear), true);
    else if (Array.isArray(body.ids) && body.ids.every(Number.isInteger)) changed = setArchived(body.ids.slice(0, 500), body.archived !== false);
    else throw new HttpError(400, "Nothing to archive.");
    console.log(`[admin] ${admin} ${body.archived === false ? "restored" : "archived"} ${changed} request(s)`);
    return Response.json({ changed, requests: adminRequests() });
  } catch (e) {
    return jsonError(e);
  }
}
