import { requireAdmin } from "@/lib/admin";
import { adminHeroes } from "@/lib/hero-chat";
import { phonesHere } from "@/lib/presence";
import { jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every Hero. */
export async function GET() {
  try {
    await requireAdmin();
    const here = phonesHere();
    return Response.json({ heroes: adminHeroes().map((h) => ({ ...h, here: here.has(h.phone) })) });
  } catch (e) {
    return jsonError(e);
  }
}
