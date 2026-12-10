import { adminPhones } from "@/lib/admin";
import { verifyOtp } from "@/lib/otp";
import { endSession, sessionPhone, startSession } from "@/lib/session";
import { clientOf, jsonError, prettyPhone } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Who is signed in on this device? */
export async function GET() {
  const phone = await sessionPhone();
  return Response.json({ phone, pretty: phone ? prettyPhone(phone) : null, admin: !!phone && adminPhones().has(phone) });
}

/** Sign in with a "login" code: {otpId, code} */
export async function POST(req: Request) {
  try {
    const { otpId, code } = (await req.json()) as { otpId: string; code: string };
    const { phone } = await verifyOtp(otpId, code, "login", clientOf(req));
    await startSession(phone);
    return Response.json({ phone, pretty: prettyPhone(phone) });
  } catch (e) {
    return jsonError(e);
  }
}

/** Sign out on this device */
export async function DELETE() {
  await endSession();
  return Response.json({ ok: true });
}
