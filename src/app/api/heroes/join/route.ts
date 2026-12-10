import crypto from "node:crypto";
import QRCode from "qrcode";
import { db, now } from "@/lib/db";
import { verifyOtp } from "@/lib/otp";
import { startSession } from "@/lib/session";
import { botLink, telegramIsSimulated } from "@/lib/telegram";
import { clientOf, HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";

/** Step 2 of joining: check the code, create the Hero, and return the Telegram link + QR code. */
export async function POST(req: Request) {
  try {
    const { otpId, code } = (await req.json()) as { otpId: string; code: string };
    const { phone, payload } = await verifyOtp<{ nickname: string; area: string; terms?: string }>(otpId, code, "hero", clientOf(req));
    if (db().prepare("SELECT 1 FROM heroes WHERE phone = ? AND removed_at IS NOT NULL").get(phone)) throw new HttpError(403, "This number can’t join as a Hero. Please contact the IslandHero team.");
    await startSession(phone); // a verified Hero is signed in on this device too
    const token = crypto.randomBytes(9).toString("base64url");
    db()
      .prepare("INSERT INTO heroes (nickname, area, phone, start_token, created_at, terms_version, terms_accepted_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      // which Terms version they agreed to when the code was sent (codes sent before this change carry none)
      .run(payload.nickname, payload.area, phone, token, now(), payload.terms ?? null, payload.terms ? now() : null);
    const link = await botLink(token);
    const qrSvg = await QRCode.toString(link, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
    return Response.json({ token, link, qrSvg, simulated: telegramIsSimulated(), nickname: payload.nickname, area: payload.area });
  } catch (e) {
    return jsonError(e);
  }
}
