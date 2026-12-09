import { broadcastRequest } from "@/lib/bot";
import { categorize } from "@/lib/classify";
import { toCoordinator } from "@/lib/escalation";
import { db, getRequest, listAreas, now } from "@/lib/db";
import { parseDetails, type Details } from "@/lib/details";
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
 * Either way the optional category, urgency, needs and place come along (see lib/details.ts).
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { otpId?: string; code?: string; text?: string; area?: string } & Record<string, unknown>;
    let phone: string, text: string, area: string, details: Details;

    if (body.otpId) {
      const v = await verifyOtp<{ text: string; area: string } & Record<string, unknown>>(body.otpId, body.code || "", "request", clientOf(req));
      ({ phone } = v);
      ({ text, area } = v.payload);
      details = parseDetails(v.payload); // codes sent before this version carry no details: all empty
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
      details = parseDetails(body);
    }

    const recent = db().prepare("SELECT COUNT(*) AS n FROM requests WHERE phone = ? AND created_at > ?").get(phone, now() - 3600_000) as { n: number };
    if (recent.n >= MAX_PER_HOUR) throw new HttpError(429, "You have sent several requests this hour. If it is an emergency, call 102, 118 or 119.");

    // the person's own choice wins; otherwise sort the text into a category as before
    const { category, by } = details.category ? { category: details.category, by: "person" as const } : await categorize(text);
    const ins = db()
      .prepare("INSERT INTO requests (text, category, category_by, area, phone, created_at, urgency, needs, place) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(text, category, by, area, phone, now(), details.urgency, details.needs.join(","), details.place);
    const id = Number(ins.lastInsertRowid);
    const reqCode = `R-${1000 + id}`;
    db().prepare("UPDATE requests SET code = ? WHERE id = ?").run(reqCode, id);
    const sent = await broadcastRequest(getRequest(id)!);
    // nobody could be alerted (e.g. a red warning and no phone helpers yet): go to the coordinator straight away
    if (sent === 0 && (await toCoordinator(getRequest(id)!, "no Hero could be alerted"))) db().prepare("UPDATE requests SET escalated_at = ? WHERE id = ?").run(now(), id);
    return Response.json({ code: reqCode, sent });
  } catch (e) {
    return jsonError(e);
  }
}
