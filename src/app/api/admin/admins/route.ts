import { addAdmin, listAdmins, removeAdmin, requireOwner } from "@/lib/admin";
import { jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Everyone with admin access. Owners only, like the rest of this route. */
export async function GET() {
  try {
    await requireOwner();
    return Response.json({ admins: listAdmins() });
  } catch (e) {
    return jsonError(e);
  }
}

/** Add an admin: {phone, name} */
export async function POST(req: Request) {
  try {
    const owner = await requireOwner();
    const { phone, name } = (await req.json()) as { phone?: string; name?: string };
    const added = addAdmin(String(phone ?? ""), String(name ?? ""), owner);
    console.log(`[admin] ${owner} added admin ${added}`);
    return Response.json({ admins: listAdmins() });
  } catch (e) {
    return jsonError(e);
  }
}

/** Remove an admin: {phone} */
export async function DELETE(req: Request) {
  try {
    const owner = await requireOwner();
    const { phone } = (await req.json()) as { phone?: string };
    const removed = removeAdmin(String(phone ?? ""));
    console.log(`[admin] ${owner} removed admin ${removed}`);
    return Response.json({ admins: listAdmins() });
  } catch (e) {
    return jsonError(e);
  }
}
