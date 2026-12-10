import { adminRequest, adminRequests, requireAdmin, requireSuper } from "@/lib/admin";
import { deleteRequest, removeRequest, restoreRequest } from "@/lib/bot";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** {action}: "remove" from the public site, "restore" it, or (super admins, once removed) "delete" it for good. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const id = Number((await params).id);
    const { action } = (await req.json()) as { action?: string };
    const r = adminRequest(id);
    if (!r) throw new HttpError(404, "Request not found.");
    if (action === "remove") await removeRequest(id);
    else if (action === "restore") restoreRequest(id);
    else if (action === "delete") {
      await requireSuper();
      if (!deleteRequest(id)) throw new HttpError(409, "Remove it from the website first.");
    } else throw new HttpError(400, "Unknown action.");
    console.log(`[admin] ${admin} ${action} request ${r.code}`);
    return Response.json({ requests: adminRequests() });
  } catch (e) {
    return jsonError(e);
  }
}
