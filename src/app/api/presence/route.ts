import { checkIn, checkOut } from "@/lib/presence";
import { sessionPhone } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** An open page checking in: {id, path}, or {id, leave: true} as it closes. */
export async function POST(req: Request) {
  const { id, path, leave } = (await req.json().catch(() => ({}))) as { id?: unknown; path?: unknown; leave?: unknown };
  if (typeof id !== "string" || !/^[A-Za-z0-9-]{16,40}$/.test(id)) return new Response(null, { status: 400 });
  if (leave === true) checkOut(id);
  else checkIn(id, typeof path === "string" ? path.slice(0, 200) : "/", await sessionPhone());
  return new Response(null, { status: 204 });
}
