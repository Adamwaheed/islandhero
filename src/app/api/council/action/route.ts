import { councilClose, councilReopen, councilSendToHero } from "@/lib/bot";
import { addContact, addMember, councilHeroes, councilRequest, removeContact, removeMember, requireCouncil } from "@/lib/council";
import { sessionPhone } from "@/lib/session";
import { HttpError, jsonError } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Dashboard actions for coordinators of an approved council. Requests can only be changed on the
 * council's own places. {action, …}:
 *   addMember {name, phone} · removeMember {phone} · addContact {kind, label, phone} · removeContact {id}
 *   sendToHero {code, heroId} · reopen {code} · close {code} · duplicate {code, of}
 */
export async function POST(req: Request) {
  try {
    const me = await sessionPhone();
    const { council, areas } = requireCouncil(me);
    const b = (await req.json()) as Record<string, unknown>;
    const req_ = () => councilRequest(String(b.code ?? ""), areas);
    switch (b.action) {
      case "addMember": addMember(council.id, b); break;
      case "removeMember": removeMember(council.id, String(b.phone ?? ""), me!); break;
      case "addContact": addContact(council.id, b); break;
      case "removeContact": removeContact(council.id, Number(b.id)); break;
      case "sendToHero": {
        const r = req_();
        if (r.status !== "open") throw new HttpError(400, "Only requests waiting for a Hero can be sent.");
        // only the Heroes their dashboard lists
        if (!councilHeroes(areas).some((h) => h.id === Number(b.heroId))) throw new HttpError(400, "That Hero can't be reached on Telegram.");
        if (!(await councilSendToHero(r, Number(b.heroId), council.name))) throw new HttpError(400, "That Hero can't be reached on Telegram.");
        break;
      }
      case "reopen": {
        const r = req_();
        if (r.status !== "accepted") throw new HttpError(400, "Only requests with a Hero on the way can be put back to open.");
        await councilReopen(r);
        break;
      }
      case "close": {
        const r = req_();
        if (r.status === "done" || r.status === "cancelled") throw new HttpError(400, "This request is already closed.");
        await councilClose(r, council.name);
        break;
      }
      case "duplicate": {
        const r = req_();
        const of = councilRequest(String(b.of ?? ""), areas);
        if (of.code === r.code) throw new HttpError(400, "Choose a different request.");
        if (r.status === "done" || r.status === "cancelled") throw new HttpError(400, "This request is already closed.");
        await councilClose(r, council.name, of.code);
        break;
      }
      default: throw new HttpError(400, "Unknown action.");
    }
    return Response.json({ ok: true });
  } catch (e) {
    return jsonError(e);
  }
}
