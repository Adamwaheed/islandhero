import { requireAdmin } from "@/lib/admin";
import { adminPost, checkAudience, groupDetail, markGroupRead, setShare } from "@/lib/groups";
import { jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The groups, and one group's chat: ?audience=<island>, or none for all Heroes. */
export async function GET(req: Request) {
  try {
    await requireAdmin();
    return Response.json(groupDetail(checkAudience(new URL(req.url).searchParams.get("audience") ?? "")));
  } catch (e) {
    return jsonError(e);
  }
}

/** {audience} with {body} to message the group, {share} to say whether Heroes see each other's replies, or {read}. */
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const { audience: a, body, share, read } = (await req.json()) as { audience?: string; body?: string; share?: boolean; read?: number };
    const audience = checkAudience(a);
    if (typeof share === "boolean") setShare(audience, share);
    else if (Number.isInteger(read)) markGroupRead(audience, read!);
    else {
      adminPost(audience, String(body ?? ""), admin);
      console.log(`[admin] ${admin} messaged ${audience || "all Heroes"}`);
    }
    return Response.json(groupDetail(audience));
  } catch (e) {
    return jsonError(e);
  }
}
