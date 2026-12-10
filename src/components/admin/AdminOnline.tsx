"use client";
import { useEffect, useState } from "react";
import type { Person } from "@/lib/presence";
import { call, pretty, since } from "./shared";

/** Who has the website open right now. Unknown visitors are grouped by the page they are on. */
export default function AdminOnline() {
  const [people, setPeople] = useState<(Person & { me: boolean })[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = () => call<{ people: (Person & { me: boolean })[] }>("/api/admin/presence").then((d) => { setPeople(d.people); setFailed(false); }).catch(() => setFailed(true));
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  const known = people?.filter((p) => p.phone) ?? [];
  const visitors = new Map<string, number>();
  for (const p of people ?? []) if (!p.phone) visitors.set(p.pages[0], (visitors.get(p.pages[0]) ?? 0) + 1);

  return (
    <section className="ad-online" aria-label="On the website now">
      <h2>{failed ? "Can’t tell who is on the website right now" : !people ? "Checking who is on the website…" : <span className="ad-on">{people.length === 1 ? "1 person" : `${people.length} people`} on the website now</span>}</h2>
      {!failed && people && (
        <ul>
          {known.map((p) => (
            <li key={p.key}>
              <b>{p.me ? "You" : p.name}</b> <span>{p.role === "Signed in" ? "" : `${p.role} · `}{p.role !== "Signed in" && !p.me && p.phone?.startsWith("+") ? `${pretty(p.phone)} · ` : ""}{p.pages.join(", ")} · {since(p.since)}</span>
            </li>
          ))}
          {[...visitors].map(([page, n]) => <li key={page}><b>{n === 1 ? "1 visitor" : `${n} visitors`}</b> <span>{page}</span></li>)}
        </ul>
      )}
    </section>
  );
}
