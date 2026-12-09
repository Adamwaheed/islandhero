import { owlBalance, owlSendSms, owlSenderIds } from "@/lib/msgowl";
import { normalizePhone } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Development only, and only from this computer: check MessageOwl keys and send a test SMS. */
function allowed(req: Request) {
  const host = (req.headers.get("host") || "").split(":")[0];
  return process.env.NODE_ENV !== "production" && (host === "localhost" || host === "127.0.0.1");
}
const err = (e: unknown) => {
  const x = e as { status?: number; message?: string };
  return Response.json({ ok: false, status: x.status, error: x.message || String(e) }, { status: 502 });
};

/** GET → balance and sender IDs */
export async function GET(req: Request) {
  if (!allowed(req)) return new Response("not found", { status: 404 });
  try {
    return Response.json({ ok: true, senderId: process.env.MSGOWL_SENDER_ID, balance: await owlBalance(), senderIds: await owlSenderIds() });
  } catch (e) {
    return err(e);
  }
}

/** POST {to, message?} → send one SMS through MessageOwl */
export async function POST(req: Request) {
  if (!allowed(req)) return new Response("not found", { status: 404 });
  const { to, message } = (await req.json()) as { to: string; message?: string };
  const phone = normalizePhone(to);
  if (!phone) return Response.json({ ok: false, error: "Give a 7-digit Maldivian number." }, { status: 400 });
  try {
    const r = await owlSendSms(phone, message || "IslandHero test message: your MessageOwl SMS setup works.");
    return Response.json({ ok: true, to: phone, result: r });
  } catch (e) {
    return err(e);
  }
}
