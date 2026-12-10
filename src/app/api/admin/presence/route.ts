import { requireAdmin } from "@/lib/admin";
import { peopleHere } from "@/lib/presence";
import { jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Who has the website open right now. */
export async function GET() {
  try {
    const me = await requireAdmin();
    return Response.json({ people: peopleHere().map((p) => ({ ...p, me: p.phone === me })) });
  } catch (e) {
    return jsonError(e);
  }
}
