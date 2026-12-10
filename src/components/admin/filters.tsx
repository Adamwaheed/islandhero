"use client";
import { useMemo, useState } from "react";
import type { AdminRequest } from "@/lib/admin";

/** Search, island and type filters, shared by the board and the list. */
export function useFilters(rows: AdminRequest[]) {
  const [q, setQ] = useState("");
  const [area, setArea] = useState("");
  const [cat, setCat] = useState("");
  const areas = useMemo(() => [...new Set(rows.map((r) => r.area))].sort(), [rows]);
  const cats = useMemo(() => [...new Set(rows.map((r) => r.category))].sort(), [rows]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => (!area || r.area === area) && (!cat || r.category === cat) &&
      (!s || [r.code, r.text, r.area, r.hero ?? "", r.phone].some((v) => v.toLowerCase().includes(s))));
  }, [rows, q, area, cat]);
  const inputs = (
    <>
      <input className="ad-q" type="search" aria-label="Search requests" placeholder="Search code, need, Hero or phone" value={q} onChange={(e) => setQ(e.target.value)} />
      <select aria-label="Island" value={area} onChange={(e) => setArea(e.target.value)}><option value="">All islands</option>{areas.map((a) => <option key={a}>{a}</option>)}</select>
      <select aria-label="Type of need" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All types</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
    </>
  );
  return { shown, inputs };
}
