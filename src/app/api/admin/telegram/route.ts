import QRCode from "qrcode";
import { requireAdmin } from "@/lib/admin";
import { connectLink, setAlerts, telegramOf } from "@/lib/admin-telegram";
import { jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Is my Telegram connected? */
export async function GET() {
  try {
    return Response.json({ telegram: telegramOf(await requireAdmin()) });
  } catch (e) {
    return jsonError(e);
  }
}

/** {connect: true} for a link to connect my own Telegram, or {alerts: boolean}. */
export async function POST(req: Request) {
  try {
    const me = await requireAdmin();
    const { connect, alerts } = (await req.json()) as { connect?: boolean; alerts?: boolean };
    if (connect === true) {
      const link = await connectLink(me);
      return Response.json({ telegram: telegramOf(me), link, qrSvg: await QRCode.toString(link, { type: "svg", margin: 0, errorCorrectionLevel: "M" }) });
    }
    if (typeof alerts === "boolean") setAlerts(me, alerts);
    return Response.json({ telegram: telegramOf(me) });
  } catch (e) {
    return jsonError(e);
  }
}
