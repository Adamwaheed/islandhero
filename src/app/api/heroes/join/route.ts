import crypto from "node:crypto";
import QRCode from "qrcode";
import { db, now } from "@/lib/db";
import { parseHeroOptions } from "@/lib/heroes";
import { verifyOtp } from "@/lib/otp";
import { startSession } from "@/lib/session";
import { botLink, telegramIsSimulated } from "@/lib/telegram";
import { clientOf, jsonError } from "@/lib/util";

export const runtime = "nodejs";

/** Step 2 of joining: check the code, create the Hero, and return the Telegram link + QR code. */
export async function POST(req: Request) {
  try {
    const { otpId, code } = (await req.json()) as { otpId: string; code: string };
    const { phone, payload } = await verifyOtp<{ nickname: string; area: string } & Record<string, unknown>>(otpId, code, "hero", clientOf(req));
    const o = parseHeroOptions(payload); // codes sent before this version: in person only
    await startSession(phone); // a verified Hero is signed in on this device too
    const token = crypto.randomBytes(9).toString("base64url");
    db()
      .prepare("INSERT INTO heroes (nickname, area, phone, start_token, created_at, in_person, by_phone, role, langs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(payload.nickname, payload.area, phone, token, now(), o.inPerson ? 1 : 0, o.byPhone ? 1 : 0, o.role, o.langs.join(","));
    const link = await botLink(token);
    const qrSvg = await QRCode.toString(link, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
    return Response.json({ token, link, qrSvg, simulated: telegramIsSimulated(), nickname: payload.nickname, area: payload.area, byPhone: o.byPhone, inPerson: o.inPerson });
  } catch (e) {
    return jsonError(e);
  }
}
