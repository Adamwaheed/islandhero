import { broadcastRequest } from "@/lib/bot";
import { categorize } from "@/lib/classify";
import { db, getRequest, listAreas, now } from "@/lib/db";
import { verifyOtp } from "@/lib/otp";
import { listPublicRequests } from "@/lib/queries";
import { sessionPhone, startSession } from "@/lib/session";
import { clientOf, HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PER_HOUR = 5;

/** Public feed — phone numbers are never included. */
export async function GET() {
  return Response.json({ requests: listPublicRequests(30) });
}

/**
 * Post a request, either
 *  - {otpId, code}: first time on this device — check the code, post the request, and sign the device in; or
 *  - {text, area}:  already signed in — post straight away (the phone is the signed-in one).
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { otpId?: string; code?: string; text?: string; area?: string };
    let phone: string, text: string, area: string;

    if (body.otpId) {
      const v = await verifyOtp<{ text: string; area: string }>(body.otpId, body.code || "", "request", clientOf(req));
      ({ phone } = v);
      ({ text, area } = v.payload);
      await startSession(phone);
    } else {
      const signedIn = await sessionPhone();
      if (!signedIn) throw new HttpError(401, "Please verify your phone first.");
      phone = signedIn;
      text = String(body.text || "").trim();
      area = String(body.area || "");
      if (text.length < 8) throw new HttpError(400, "Please describe what you need in a few more words.");
      if (text.length > 600) throw new HttpError(400, "Please keep it under 600 characters.");
      if (!listAreas().includes(area)) throw new HttpError(400, "Please choose your island or area from the list.");
    }

    const recent = db().prepare("SELECT COUNT(*) AS n FROM requests WHERE phone = ? AND created_at > ?").get(phone, now() - 3600_000) as { n: number };
    if (recent.n >= MAX_PER_HOUR) throw new HttpError(429, "You have sent several requests this hour. If it is an emergency, call 102, 118 or 119.");

    const { category, by } = await categorize(text);
    const ins = db()
      .prepare("INSERT INTO requests (text, category, category_by, area, phone, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(text, category, by, area, phone, now());
    const id = Number(ins.lastInsertRowid);
    const reqCode = `R-${1000 + id}`;
    db().prepare("UPDATE requests SET code = ? WHERE id = ?").run(reqCode, id);
    const sent = await broadcastRequest(getRequest(id)!);
    return Response.json({ code: reqCode, sent });
  } catch (e) {
    return jsonError(e);
  }
}
