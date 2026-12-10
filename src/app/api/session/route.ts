import { isAdmin } from "@/lib/admin";
import { adminName } from "@/lib/admin-name";
import { verifyOtp } from "@/lib/otp";
import { endSession, sessionId, sessionPhone, startSession } from "@/lib/session";
import { clientOf, jsonError, prettyPhone } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Who is signed in on this device? */
export async function GET() {
  const phone = await sessionPhone(), id = await sessionId();
  const admin = !!id && isAdmin(id);
  // an admin abroad is signed in without a phone
  return Response.json({ phone, pretty: phone ? prettyPhone(phone) : null, admin, adminName: admin && !phone ? adminName(id) : null });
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
