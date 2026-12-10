import { addAdmin, listAdmins, removeAdmin, requireSuper, setRole } from "@/lib/admin";
import { jsonError } from "@/lib/util";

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

type Body = { phone?: string; name?: string; role?: string };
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

/** Add an admin: {phone, name, role} */
export const POST = (req: Request) => change(req, "added admin", (b, by) => addAdmin(String(b.phone ?? ""), String(b.name ?? ""), b.role, by));

/** Change someone's role: {phone, role} */
export const PATCH = (req: Request) => change(req, "changed the role of", (b, by) => setRole(String(b.phone ?? ""), b.role, by));

/** Remove an admin: {phone} */
export const DELETE = (req: Request) => change(req, "removed admin", (b, by) => removeAdmin(String(b.phone ?? ""), by));
