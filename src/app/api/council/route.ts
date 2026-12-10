import QRCode from "qrcode";
import { councilAreas, councilContacts, councilHeroes, councilMembers, councilRequests, createCouncil, membershipsOf, parseSignup } from "@/lib/council";
import { verifyOtp } from "@/lib/otp";
import { sessionPhone, startSession } from "@/lib/session";
import { botUsername } from "@/lib/telegram";
import { clientOf, jsonError, prettyPhone } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const approvalEmail = () => process.env.COUNCIL_APPROVAL_EMAIL || "";

/**
 * What the signed-in phone sees on /council:
 *   {state: "signin"}   not signed in
 *   {state: "none"}     signed in, not part of any council → show the sign-up form
 *   {state: "pending"}  the council is waiting for approval → show the code and where to email
 *   {state: "approved", …dashboard}
 */
export async function GET() {
  try {
    const phone = await sessionPhone();
    if (!phone) return Response.json({ state: "signin" });
    const m = membershipsOf(phone)[0];
    if (!m) return Response.json({ state: "none", phone: prettyPhone(phone) });
    const c = m.council;
    if (c.status !== "approved")
      return Response.json({ state: "pending", council: { code: c.code, name: c.name, email: c.email, areas: councilAreas(c.id) }, approvalEmail: approvalEmail() });
    const areas = councilAreas(c.id);
    const link = `https://t.me/${await botUsername()}?start=council_${m.start_token}`;
    return Response.json({
      state: "approved",
      council: { code: c.code, name: c.name, areas },
      me: { name: m.name, phone: prettyPhone(m.phone), telegram: !!m.chat_id, link, qrSvg: await QRCode.toString(link, { type: "svg", margin: 0 }) },
      members: councilMembers(c.id).map((x) => ({ name: x.name, phone: prettyPhone(x.phone), raw: x.phone, telegram: !!x.chat_id, me: x.phone === phone })),
      contacts: councilContacts(c.id).map((x) => ({ ...x, pretty: prettyPhone(x.phone) })),
      requests: councilRequests(areas).map((r) => ({
        code: r.code, text: r.text, category: r.category, area: r.area, status: r.status, urgency: r.urgency, needs: r.needs, place: r.place,
        phone: prettyPhone(r.phone), hero: r.hero, heroRole: r.hero_role, alerted: r.alerted, createdAt: r.created_at,
        escalated: !!r.escalated_at, storm: r.storm, mergedInto: r.merged_into,
      })),
      heroes: councilHeroes(areas).map(({ id, nickname, area, in_person, by_phone, role, langs }) => ({ id, nickname, area, inPerson: !!in_person, byPhone: !!by_phone, role, langs })),
    });
  } catch (e) {
    return jsonError(e);
  }
}

/** Sign up a council: {otpId, code}, the code sent by /api/otp with purpose "council". */
export async function POST(req: Request) {
  try {
    const { otpId, code } = (await req.json()) as { otpId: string; code: string };
    const { phone, payload } = await verifyOtp<Record<string, unknown>>(otpId, code, "council", clientOf(req));
    const c = createCouncil(phone, parseSignup(payload));
    await startSession(phone);
    return Response.json({ code: c.code, approvalEmail: approvalEmail() });
  } catch (e) {
    return jsonError(e);
  }
}
