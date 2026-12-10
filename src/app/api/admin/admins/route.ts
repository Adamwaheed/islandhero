import { addAdmin, addAdminAbroad, changeable, listAdmins, removeAdmin, requireSuper, setRole } from "@/lib/admin";
import { inviteLink } from "@/lib/admin-telegram";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Everyone with admin access. Super admins only, like the rest of this route. */
export async function GET() {
  try {
    await requireSuper();
    return Response.json({ admins: listAdmins() });
  } catch (e) {
    return jsonError(e);
  }
}

type Body = { phone?: string; name?: string; role?: string; abroad?: boolean; invite?: boolean };
async function change(req: Request, verb: string, work: (b: Body, by: string) => string) {
  try {
    const by = await requireSuper();
    const body = (await req.json()) as Body;
    const phone = work(body, by);
    console.log(`[admin] ${by} ${verb} ${phone}${body.role ? ` (${body.role})` : ""}`);
    return Response.json({ admins: listAdmins() });
  } catch (e) {
    return jsonError(e);
  }
}

/**
 * Add an admin: {phone, name, role}. Or someone abroad, who signs in with Telegram: {name, abroad: true}, which returns
 * an invite link to send them; {phone: their id, invite: true} makes a new link and cancels the old one.
 */
export async function POST(req: Request) {
  const b = (await req.clone().json().catch(() => ({}))) as Body;
  if (!b.abroad && !b.invite) return change(req, "added admin", (x, by) => addAdmin(String(x.phone ?? ""), String(x.name ?? ""), x.role, by));
  try {
    const by = await requireSuper();
    const id = b.invite ? changeable(String(b.phone ?? ""), by) : addAdminAbroad(String(b.name ?? ""), by);
    if (!id.startsWith("tg:")) throw new HttpError(400, "They sign in by SMS, and can connect Telegram themselves.");
    const invite = await inviteLink(id);
    console.log(`[admin] ${by} invited ${id}`);
    return Response.json({ admins: listAdmins(), invite });
  } catch (e) {
    return jsonError(e);
  }
}

/** Change someone's role: {phone, role} */
export const PATCH = (req: Request) => change(req, "changed the role of", (b, by) => setRole(String(b.phone ?? ""), b.role, by));

/** Remove an admin: {phone} */
export const DELETE = (req: Request) => change(req, "removed admin", (b, by) => removeAdmin(String(b.phone ?? ""), by));
