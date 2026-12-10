import { adminRequest, checkOutcome, requireAdmin, saveOutcome } from "@/lib/admin";
import { adminSetStatus, type AdminStatus } from "@/lib/bot";
import { adminDetail } from "@/lib/dispatch";
import { OUTCOMES } from "@/lib/outcomes";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One request with its whole chat and the Heroes who could help. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const id = Number((await params).id);
    if (!adminRequest(id)) throw new HttpError(404, "Request not found.");
    return Response.json(adminDetail(id));
  } catch (e) {
    return jsonError(e);
  }
}

const STATUSES: AdminStatus[] = ["open", "accepted", "done", "cancelled"];

/** Move a request to another column: {status}. Finishing it, or changing how it ended, also takes {outcome, note} for the public. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const id = Number((await params).id);
    const { status, outcome, note } = (await req.json()) as { status: AdminStatus; outcome?: string; note?: string };
    if (!STATUSES.includes(status)) throw new HttpError(400, "Unknown status.");
    const r = adminRequest(id);
    if (!r) throw new HttpError(404, "Request not found.");
    const end = status === "done" || status === "cancelled" ? checkOutcome(r, status, outcome, note) : null;
    try {
      await adminSetStatus(id, status, end ? OUTCOMES[end.outcome].text : undefined);
    } catch (err) {
      throw new HttpError(409, (err as Error).message);
    }
    if (end) saveOutcome(id, end);
    console.log(`[admin] ${admin} set request ${id} to ${status}`);
    return Response.json(adminDetail(id));
  } catch (e) {
    return jsonError(e);
  }
}
