import { requireAdmin } from "@/lib/admin";
import { adminHero, markRead, messageHero, teamMessages } from "@/lib/hero-chat";
import { phonesHere } from "@/lib/presence";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function detail(id: number) {
  const hero = adminHero(id);
  if (!hero) throw new HttpError(404, "Hero not found.");
  return { hero: { ...hero, here: phonesHere().has(hero.phone) }, messages: teamMessages(id) };
}

/** One Hero and the team's chat with them. */
export async function GET(_req: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    return Response.json(detail(Number((await params).id)));
  } catch (e) {
    return jsonError(e);
  }
}

/** Send the Hero a Telegram message: {body}. Or mark the chat read up to a message: {read: id}. */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin();
    const id = Number((await params).id);
    const { body, read } = (await req.json()) as { body?: string; read?: number };
    if (Number.isInteger(read)) markRead(id, read!);
    else {
      await messageHero(id, String(body ?? ""), admin);
      console.log(`[admin] ${admin} messaged hero ${id}`);
    }
    return Response.json(detail(id));
  } catch (e) {
    return jsonError(e);
  }
}
