import { listAreas } from "@/lib/db";
import { issueOtp } from "@/lib/otp";
import { TERMS_VERSION } from "@/lib/terms";
import { clientOf, HttpError, jsonError, normalizePhone } from "@/lib/util";

export const runtime = "nodejs";

/**
 * Step 1 of both flows: validate the form and text a code.
 * purpose "request": {text, area, phone}
 * purpose "hero":    {nickname, area, phone, agree} — agree must be true (the disclaimer and Terms, see lib/terms.ts)
 * purpose "login":   {phone} — sign in to see your requests
 */
export async function POST(req: Request) {
  try {
    const client = clientOf(req);
    const body = (await req.json()) as Record<string, string>;
    const purpose = body.purpose;
    const phone = normalizePhone(body.phone);
    const area = String(body.area || "");
    if (!phone) throw new HttpError(400, "Enter a 7-digit Maldivian phone number.");
    if (purpose === "login") return Response.json(await issueOtp(phone, "login", {}, client));
    if (!listAreas().includes(area)) throw new HttpError(400, "Please choose your location.");

    if (purpose === "request") {
      const text = String(body.text || "").trim();
      if (text.length < 8) throw new HttpError(400, "Please describe what you need in a few more words.");
      if (text.length > 600) throw new HttpError(400, "Please keep it under 600 characters.");
      return Response.json(await issueOtp(phone, "request", { text, area }, client));
    }
    if (purpose === "hero") {
      const nickname = String(body.nickname || "").trim().replace(/\s+/g, " ");
      if (nickname.length < 2 || nickname.length > 24) throw new HttpError(400, "Your nickname should be 2 to 24 characters.");
      if ((body as Record<string, unknown>).agree !== true) throw new HttpError(400, "Please read and tick the box to agree before joining.");
      return Response.json(await issueOtp(phone, "hero", { nickname, area, terms: TERMS_VERSION }, client));
    }
    throw new HttpError(400, "Unknown purpose.");
  } catch (e) {
    return jsonError(e);
  }
}
