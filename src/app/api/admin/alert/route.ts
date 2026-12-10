import { requireSuper } from "@/lib/admin";
import { activeAlert, ALERT_LEVELS, clearAlert, setAlert, type AlertLevel } from "@/lib/alert";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The weather alert on every page. Super admins only, like the rest of this route. */
export async function GET() {
  try {
    await requireSuper();
    return Response.json({ alert: activeAlert() });
  } catch (e) {
    return jsonError(e);
  }
}

/** Put one up, replacing any other: {level, message, shelters} */
export async function POST(req: Request) {
  try {
    const by = await requireSuper();
    const b = (await req.json()) as { level?: string; message?: string; shelters?: string };
    const message = String(b.message ?? "").trim(), shelters = String(b.shelters ?? "").trim();
    if (!(ALERT_LEVELS as readonly string[]).includes(String(b.level))) throw new HttpError(400, "Choose a colour.");
    if (message.length < 5 || message.length > 400) throw new HttpError(400, "Write a message of 5 to 400 characters.");
    if (shelters.length > 400) throw new HttpError(400, "Please keep the shelters under 400 characters.");
    const alert = setAlert(b.level as AlertLevel, message, shelters);
    console.log(`[admin] ${by} set a ${alert.level} weather alert`);
    return Response.json({ alert });
  } catch (e) {
    return jsonError(e);
  }
}

/** Take it down. */
export async function DELETE() {
  try {
    const by = await requireSuper();
    clearAlert();
    console.log(`[admin] ${by} took the weather alert down`);
    return Response.json({ alert: null });
  } catch (e) {
    return jsonError(e);
  }
}
