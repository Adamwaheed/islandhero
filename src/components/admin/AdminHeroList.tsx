"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { AdminHero } from "@/lib/hero-chat";
import AdminHeroMap from "./AdminHeroMap";
import { useAdmin } from "./AdminShell";
import { call, pretty } from "./shared";

type Hero = AdminHero & { here: boolean };

/** Everyone who has joined as a Hero, as clusters or as a list. */
export default function AdminHeroList() {
  const [heroes, setHeroes] = useState<Hero[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [area, setArea] = useState("");
  const [show, setShow] = useState("");
  const [view, setView] = useState<"map" | "list">("map");
  const [tall, setTall] = useState(false); // phones
  const { rows } = useAdmin();

  useEffect(() => {
    const m = matchMedia("(max-width: 760px)");
    const set = () => setTall(m.matches);
    set();
    m.addEventListener("change", set);
    return () => m.removeEventListener("change", set);
  }, []);

  useEffect(() => {
    const load = () => call<{ heroes: Hero[] }>("/api/admin/heroes").then((d) => { setHeroes(d.heroes); setError(""); }).catch((e: Error) => setError(e.message));
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  const areas = useMemo(() => [...new Set(heroes?.map((h) => h.area))].sort(), [heroes]);
  const s = q.trim().toLowerCase();
  const current = heroes?.filter((h) => !h.removed);
  const list = (heroes ?? []).filter((h) =>
    h.removed === (show === "removed") && (!area || h.area === area) &&
    (!show || show === "removed" || (show === "paused" && h.paused) || (show === "telegram" && h.linked) || (show === "none" && !h.linked) || (show === "helping" && h.helping) || (show === "new" && h.unread > 0)) &&
    (!s || [h.nickname, h.area, h.phone, pretty(h.phone)].some((v) => v.toLowerCase().includes(s))));

  // islands where someone is waiting; left out while a filter is on, so only what matches is shown
  const waiting = new Map<string, number>();
  for (const r of rows) if (r.status === "open" && !r.archivedAt && !r.removedAt) waiting.set(r.area, (waiting.get(r.area) ?? 0) + 1);
  const shown = new Set(list.map((h) => h.area));
  if (s || area || show) for (const a of waiting.keys()) if (!shown.has(a)) waiting.delete(a);

  return (
    <>
      <div className="ad-top">
        <div>
          <h1>Heroes</h1>
          {current && <p>{current.length} joined, {current.filter((h) => h.linked).length} on Telegram, {current.filter((h) => h.helping).length} helping now.</p>}
        </div>
        <div className="ad-tools">
          <input className="ad-q" type="search" aria-label="Search Heroes" placeholder="Search name, island or phone" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Island" value={area} onChange={(e) => setArea(e.target.value)}><option value="">All islands</option>{areas.map((a) => <option key={a}>{a}</option>)}</select>
          <select aria-label="Show" value={show} onChange={(e) => setShow(e.target.value)}>
            <option value="">All Heroes</option><option value="new">New messages</option><option value="helping">Helping now</option><option value="telegram">On Telegram</option><option value="none">Not on Telegram</option><option value="paused">Paused</option><option value="removed">Removed</option>
          </select>
          <div className="ad-seg" role="group" aria-label="View">
            <button aria-pressed={view === "map"} onClick={() => setView("map")}>Clusters</button>
            <button aria-pressed={view === "list"} onClick={() => setView("list")}>List</button>
          </div>
        </div>
      </div>
      {error && <p className="ad-err" role="alert">{error}</p>}
      {view === "map" ? (!heroes || (!list.length && !waiting.size) ? <p className="ad-none">{!heroes ? (error ? "" : "Loading…") : "No Heroes match."}</p> : <AdminHeroMap heroes={list} waiting={waiting} tall={tall} />) : (
      <div className="ad-table" role="region" aria-label="Heroes" tabIndex={0}>
        <table style={{ minWidth: 760 }}>
          <thead><tr><th scope="col">Hero</th><th scope="col">Island</th><th scope="col">Phone</th><th scope="col">Status</th><th scope="col">Helped</th><th scope="col">Chat</th></tr></thead>
          <tbody>
            {list.map((h) => (
              <tr key={h.id}>
                <th scope="row"><Link href={`/admin/heroes/${h.id}`}>{h.nickname}</Link>{h.unread > 0 && <span className="rep">{h.unread} new</span>}{h.here && <small className="ad-on">On the website</small>}</th>
                <td>{h.area}</td><td><a href={`tel:${h.phone}`}>{pretty(h.phone)}</a></td>
                <td>{h.helping ? <>Helping on <Link href={`/admin/requests/${h.helping.id}`}>{h.helping.code}</Link></> : h.removed ? <span className="muted">Removed</span> : h.paused ? "Paused" : h.linked ? "Ready" : <span className="muted">Not on Telegram</span>}</td>
                <td>{h.helped}</td>
                <td><Link className="ad-link" href={`/admin/heroes/${h.id}`} aria-label={`Chat with ${h.nickname}`}>{h.linked ? "Chat" : "View"}</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="ad-none">{!heroes ? (error ? "" : "Loading…") : "No Heroes match."}</p>}
      </div>
      )}
    </>
  );
}
