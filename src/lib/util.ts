/** Normalise a Maldivian number to +960XXXXXXX. Returns null if it isn't 7 digits after the country code. */
export function normalizePhone(input: string): string | null {
  const digits = String(input || "").replace(/\D/g, "").replace(/^00/, "").replace(/^960(?=\d{7}$)/, "");
  return /^\d{7}$/.test(digits) ? "+960" + digits : null;
}

/** +9607771234 -> +960 777 1234 */
export function prettyPhone(p: string): string {
  const m = /^\+960(\d{3})(\d{4})$/.exec(p);
  return m ? `+960 ${m[1]} ${m[2]}` : p;
}

export function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function jsonError(e: unknown) {
  if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export type Client = { ip: string; net: string };

/**
 * The caller's address. In production the app listens on 127.0.0.1 only and Caddy is the one proxy in front:
 * Caddy puts the real client address at the end of X-Forwarded-For (newer Caddy drops anything a client sent
 * itself; older Caddy keeps it in front), so the last entry can be trusted. `net` is the surrounding network (IPv4 /24, IPv6 /64), so one person
 * cycling through nearby addresses is still counted together.
 */
export function clientOf(req: Request): Client {
  // the last entry is the one Caddy itself added, whatever a client put in front of it
  const ip = (req.headers.get("x-forwarded-for")?.split(",").pop() || req.headers.get("x-real-ip") || "local").trim().toLowerCase();
  const net = ip.includes(":") ? ip.split(":").slice(0, 4).join(":") + "::/64" : ip.split(".").slice(0, 3).join(".") + ".0/24";
  return { ip, net };
}
