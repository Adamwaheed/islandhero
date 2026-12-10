import { requestByToken, subscribe, type ChatMessage } from "@/lib/chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Server-sent events: new chat messages appear on the page the moment they are stored. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const r = requestByToken((await params).token);
  if (!r) return new Response("not found", { status: 404 });
  const enc = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(ctl) {
      const send = (s: string) => { try { ctl.enqueue(enc.encode(s)); } catch { stop(); } };
      send("retry: 3000\n\n");
      const off = subscribe(r.id, (m: ChatMessage) => send(`data: ${JSON.stringify(m)}\n\n`));
      const ping = setInterval(() => send(": ping\n\n"), 20_000);
      stop = () => { off(); clearInterval(ping); try { ctl.close(); } catch {} };
      req.signal.addEventListener("abort", () => stop());
    },
    cancel() { stop(); },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
