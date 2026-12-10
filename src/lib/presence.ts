import { isSuper } from "./admin";
import { requestByToken } from "./chat";
import { db } from "./db";
import { alertByToken } from "./dispatch";
import { prettyPhone } from "./util";

/*
 * Who has the website open right now. Pages check in every 15 s while they are on screen. Kept in memory only
 * (the app is one process): nobody's browsing is stored, and the list empties itself when people leave.
 */
const HERE_MS = 40_000; // two missed check-ins
const MAX = 5000;

type Visit = { at: number; since: number; phone: string | null; page: string };
const g = globalThis as unknown as { __eheeHere?: Map<string, Visit> };
const here = (g.__eheeHere ??= new Map<string, Visit>());

function sweep() {
  const old = Date.now() - HERE_MS;
  for (const [id, v] of here) if (v.at < old) here.delete(id);
}

/** A readable page name and, for private links, whose link it is. The link's secret itself is never kept. */
function where(path: string): { page: string; phone?: string } {
  const [, a = "", b = ""] = path.split(/[?#]/)[0].split("/");
  if (!a) return { page: "Home" };
  if (a === "me") return { page: "My requests" };
  if (a === "requests") return { page: "Requests" };
  if (a === "hero") return { page: "Become a Hero" };
  if (a === "admin") return { page: "Admin" };
  if (a === "r") return { page: /^[A-Za-z0-9-]{1,20}$/.test(b) ? `Request ${b}` : "A request" };
  if (a === "c") {
    const r = requestByToken(b);
    return r ? { page: `Chat for ${r.code}`, phone: r.phone } : { page: "Chat" };
  }
  if (a === "h") {
    const alert = alertByToken(b);
    return alert ? { page: `Alert for ${alert.request.code}`, phone: alert.hero.phone } : { page: "Alert" };
  }
  return { page: "Another page" };
}

export function checkIn(id: string, path: string, signedIn: string | null): void {
  if (!here.has(id) && here.size >= MAX) {
    sweep();
    if (here.size >= MAX) return;
  }
  const w = where(path);
  here.set(id, { at: Date.now(), since: here.get(id)?.since ?? Date.now(), phone: signedIn ?? w.phone ?? null, page: w.page });
}

export const checkOut = (id: string) => void here.delete(id);

export type Person = { key: string; phone: string | null; name: string; role: "Super admin" | "Admin" | "Hero" | "Signed in" | "Visitor"; pages: string[]; since: number };

/** For admins: one entry per known person (however many tabs they have), and one per unknown visitor. */
export function peopleHere(): Person[] {
  sweep();
  const people = new Map<string, Person>();
  for (const [id, v] of here) {
    const key = v.phone ?? id;
    const p = people.get(key);
    if (p) {
      if (!p.pages.includes(v.page)) p.pages.push(v.page);
      p.since = Math.min(p.since, v.since);
      continue;
    }
    let name = "Visitor", role: Person["role"] = "Visitor";
    if (v.phone) {
      const admin = db().prepare("SELECT name FROM admins WHERE phone = ?").get(v.phone) as { name: string } | undefined;
      const hero = db().prepare("SELECT nickname, area FROM heroes WHERE phone = ? ORDER BY id DESC LIMIT 1").get(v.phone) as { nickname: string; area: string } | undefined;
      role = isSuper(v.phone) ? "Super admin" : admin ? "Admin" : hero ? "Hero" : "Signed in";
      name = admin?.name || (hero ? `${hero.nickname}, ${hero.area}` : prettyPhone(v.phone));
    }
    // the visitor's own id stays on the server
    people.set(key, { key: v.phone ?? `v${people.size}`, phone: v.phone, name, role, pages: [v.page], since: v.since });
  }
  return [...people.values()].sort((a, b) => Number(!a.phone) - Number(!b.phone) || a.since - b.since);
}

/** The known phones among them. */
export function phonesHere(): Set<string> {
  sweep();
  return new Set([...here.values()].flatMap((v) => v.phone ?? []));
}

/** For everyone: just how many. */
export function countHere(): number {
  sweep();
  return new Set([...here].map(([id, v]) => v.phone ?? id)).size;
}
