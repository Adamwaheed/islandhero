import { requireSuper } from "@/lib/admin";
import { councilMembers, getCouncilByCode, listCouncils, setStatus } from "@/lib/council";
import { sendSmsSafe } from "@/lib/sms";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every council that registered. Super admins only, like the rest of this route. */
export async function GET() {
  try {
    await requireSuper();
    return Response.json({ councils: listCouncils() });
  } catch (e) {
    return jsonError(e);
  }
}

/** Approve a council, or turn it down or off: {code, status: "approved" | "rejected"} */
export async function POST(req: Request) {
  try {
    const by = await requireSuper();
    const { code, status } = (await req.json()) as { code?: string; status?: string };
    if (status !== "approved" && status !== "rejected") throw new HttpError(400, "Choose approve or reject.");
    const before = getCouncilByCode(String(code ?? ""));
    if (!before) throw new HttpError(404, "That council isn’t here any more.");
    const c = setStatus(before.code, status);
    console.log(`[admin] ${by} ${status} council ${c.code}`);
    const first = councilMembers(c.id)[0];
    if (first && status === "approved" && before.status !== "approved")
      void sendSmsSafe(first.phone, `IslandHero: ${c.name} (${c.code}) is approved. Open the council dashboard: ${process.env.APP_URL || "https://islandhero.org"}/council`);
    return Response.json({ councils: listCouncils() });
  } catch (e) {
    return jsonError(e);
  }
}
