import { adminRequests, requireAdmin } from "@/lib/admin";
import { jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every request, for the admin board. */
export async function GET() {
  try {
    await requireAdmin();
    return Response.json({ requests: adminRequests() });
  } catch (e) {
    return jsonError(e);
  }
}
