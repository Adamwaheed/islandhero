import { requireAdmin } from "@/lib/admin";
import { adminMessage, resendChatLink } from "@/lib/chat";
import { adminDetail } from "@/lib/dispatch";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Write to the requester: {body} (the first one also texts them the chat link), or {resend: true} to text it again. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const id = Number((await params).id);
    if (!Number.isInteger(id)) throw new HttpError(404, "Request not found.");
    const { body, resend } = (await req.json()) as { body?: string; resend?: boolean };
    const note = resend === true ? await resendChatLink(id) : await adminMessage(id, String(body ?? ""));
    console.log(`[admin] ${admin} ${resend === true ? "resent the chat link for" : "wrote in the chat of"} request ${id}`);
    return Response.json({ ...adminDetail(id), note });
  } catch (e) {
    return jsonError(e);
  }
}
