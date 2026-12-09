import { listRequestsByPhone } from "@/lib/queries";
import { sessionPhone } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in person's own requests, newest first. */
export async function GET() {
  const phone = await sessionPhone();
  if (!phone) return Response.json({ error: "Please sign in with your phone first." }, { status: 401 });
  return Response.json({ requests: listRequestsByPhone(phone) });
}
