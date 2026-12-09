import { getPublicRequest } from "@/lib/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const r = getPublicRequest(code);
  if (!r) return Response.json({ error: "Request not found." }, { status: 404 });
  return Response.json({ request: r });
}
