import { adminRequest, requireAdmin } from "@/lib/admin";
import { adminSetStatus, type AdminStatus } from "@/lib/bot";
import { listMessages } from "@/lib/chat";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One request with its whole chat. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const id = Number((await params).id);
    const r = adminRequest(id);
    if (!r) throw new HttpError(404, "Request not found.");
    return Response.json({ request: r, messages: listMessages(id) });
  } catch (e) {
    return jsonError(e);
  }
}

const STATUSES: AdminStatus[] = ["open", "accepted", "done", "cancelled"];

/** Move a request to another column: {status}. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const id = Number((await params).id);
    const { status } = (await req.json()) as { status: AdminStatus };
    if (!STATUSES.includes(status)) throw new HttpError(400, "Unknown status.");
    if (!adminRequest(id)) throw new HttpError(404, "Request not found.");
    try {
      await adminSetStatus(id, status);
    } catch (err) {
      throw new HttpError(409, (err as Error).message);
    }
    console.log(`[admin] ${admin} set request ${id} to ${status}`);
    return Response.json({ request: adminRequest(id), messages: listMessages(id) });
  } catch (e) {
    return jsonError(e);
  }
}
