import http from "node:http";
import net from "node:net";
import tls from "node:tls";

/*
 * HTTP to MessageOwl, which sits behind Cloudflare. Our server's normal route to it goes through Paris and loses a lot
 * of traffic (found 10 December 2026: half of all calls stuck), while Cloudflare's Mumbai addresses answer in 20 ms.
 * Any Cloudflare address can serve any of its sites, so we try Mumbai first and the normal addresses right after.
 * Whichever address it is, it must show MessageOwl's own certificate before anything is sent. Also, unlike fetch(), we:
 *  - open several connections a moment apart and use whichever is ready first. Nothing has been sent yet, so this
 *    can't send anything twice;
 *  - say whether a request that failed had already been sent. If it had, the SMS may well arrive, and sending it
 *    again could mean getting it twice.
 */

/** It never reached them: safe to try again. */
export class NotSent extends Error {}
/** It was sent, but no answer came back: it may have worked. */
export class NoAnswer extends Error {}

/** Cloudflare addresses near us. MSGOWL_EDGE_IPS replaces the list; empty turns this off. */
const EDGE = (process.env.MSGOWL_EDGE_IPS ?? "104.18.0.1,104.20.0.1,104.26.0.1").split(",").map((x) => x.trim()).filter(Boolean);
const refused = new Map<string, number>(); // addresses that won't serve MessageOwl, and when they said so
const REFUSED_MS = 10 * 60_000;

/** Which address to try, and how long after the start. */
function attempts(url: URL): { host: string; at: number }[] {
  const edge = url.protocol === "https:" && /(^|\.)msgowl\.com$/.test(url.hostname) ? EDGE.filter((ip) => Date.now() - (refused.get(ip) ?? 0) > REFUSED_MS) : [];
  const own = (edge.length ? [1200, 2500, 4500, 7000] : [0, 1200, 2500, 4500, 7000]).map((at) => ({ host: url.hostname, at }));
  return [...edge.map((host, i) => ({ host, at: i * 400 })), ...own];
}

const CONNECT_MS = 15_000;
const ANSWER_MS = 30_000;

function connect(url: URL): Promise<{ socket: net.Socket; via: string }> {
  const secure = url.protocol === "https:";
  const port = Number(url.port) || (secure ? 443 : 80);
  return new Promise((resolve, reject) => {
    const tries = attempts(url);
    const sockets: net.Socket[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    let over = false, failed = 0, why = "timed out";
    const end = (winner?: net.Socket, via = "") => {
      if (over) return;
      over = true;
      timers.forEach(clearTimeout);
      for (const s of sockets) if (s !== winner) s.destroy();
      if (winner) resolve({ socket: winner, via });
      else reject(new NotSent(`could not connect to ${url.host}: ${why}`));
    };
    for (const { host, at } of tries)
      timers.push(setTimeout(() => {
        const s = secure ? tls.connect({ host, port, servername: url.hostname, ALPNProtocols: ["http/1.1"] }) : net.connect({ host, port });
        sockets.push(s);
        s.once(secure ? "secureConnect" : "connect", () => { s.setNoDelay(true); end(s, host); });
        s.on("error", (err) => {
          why = err.message;
          if (++failed === tries.length) end();
        });
      }, at));
    timers.push(setTimeout(() => end(), CONNECT_MS));
  });
}

export async function slowRequest(href: string, init: { method: string; headers: Record<string, string>; body?: string }) {
  const url = new URL(href);
  for (;;) {
    const { socket, via } = await connect(url);
    const res = await exchange(socket, url, init);
    // Cloudflare itself turned us away ("error code: 1034" and the like) before MessageOwl saw anything: use another address
    if (via !== url.hostname && res.status >= 400 && /error code: 1\d{3}|Edge IP Restricted/i.test(res.text)) {
      console.warn(`[msgowl] ${via} refused, using another route`);
      refused.set(via, Date.now());
      continue;
    }
    return res;
  }
}

function exchange(socket: net.Socket, url: URL, init: { method: string; headers: Record<string, string>; body?: string }) {
  return new Promise<{ status: number; text: string; retryAfter: string | null }>((resolve, reject) => {
    const fail = (err: Error) => {
      clearTimeout(timer);
      socket.destroy();
      reject(new NoAnswer(`no answer from ${url.host}: ${err.message}`));
    };
    const timer = setTimeout(() => fail(new Error("timed out")), ANSWER_MS);
    // the socket is already secure, so plain http.request speaks over it
    const req = http.request(
      {
        createConnection: () => socket,
        host: url.hostname,
        path: url.pathname + url.search,
        method: init.method,
        headers: { "User-Agent": "node", ...init.headers, Host: url.host, Connection: "close", ...(init.body === undefined ? {} : { "Content-Length": String(Buffer.byteLength(init.body)) }) },
      },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (d) => (text += d));
        res.on("error", fail);
        res.on("aborted", () => fail(new Error("cut off")));
        res.on("end", () => {
          clearTimeout(timer);
          socket.destroy();
          resolve({ status: res.statusCode ?? 0, text, retryAfter: (res.headers["retry-after"] as string) ?? null });
        });
      },
    );
    req.on("error", fail);
    req.end(init.body);
  });
}
