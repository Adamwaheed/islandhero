import { contactsFor } from "@/lib/council";
import { prettyPhone } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public: the focal point and taskforce numbers of the council covering a place (?area=). */
export async function GET(req: Request) {
  const area = new URL(req.url).searchParams.get("area") || "";
  const councils = contactsFor(area).map((c) => ({ council: c.council, contacts: c.contacts.map((x) => ({ kind: x.kind, label: x.label, phone: x.phone, pretty: prettyPhone(x.phone) })) }));
  return Response.json({ councils });
}
