"use client";
import * as d3 from "d3";
import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import type { AdminHero } from "@/lib/hero-chat";

type Hero = AdminHero & { here: boolean };
type Dot = d3.SimulationNodeDatum & { hero: Hero | null };
type Place = d3.SimulationNodeDatum & { area: string; r: number; dots: { hero: Hero; x: number; y: number; px: number; py: number }[] };

const GAP = 29; // half the room one Hero's dot and name need
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** Where everything goes. Worked out once per set of Heroes, so it doesn't jump around as statuses change. */
function arrange(heroes: Hero[], waiting: string[], tall: boolean): Place[] {
  const groups = d3.group(heroes, (h) => h.area);
  for (const a of waiting) if (!groups.has(a)) groups.set(a, []);
  const places: Place[] = [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([area, list]) => {
    const nodes: Dot[] = [{ hero: null, fx: 0, fy: 0 }, ...list.map((hero) => ({ hero }))];
    d3.forceSimulation(nodes).force("c", d3.forceCollide<Dot>((n) => (n.hero ? GAP : 40)).iterations(2)).force("x", d3.forceX().strength(0.12)).force("y", d3.forceY().strength(0.12)).stop().tick(160);
    // each dot is tied to the nearest one closer to the middle, which makes the branching look of a network
    const order = nodes.slice().sort((a, b) => Math.hypot(a.x!, a.y!) - Math.hypot(b.x!, b.y!));
    const dots = order.slice(1).map((n, i) => {
      const to = d3.least(order.slice(0, i + 1), (m) => Math.hypot(m.x! - n.x!, m.y! - n.y!))!;
      return { hero: n.hero!, x: n.x!, y: n.y!, px: to.x!, py: to.y! };
    });
    return { area, dots, r: Math.max(58, (d3.max(dots, (d) => Math.hypot(d.x, d.y)) ?? 0) + 36) };
  });
  d3.forceSimulation(places).force("c", d3.forceCollide<Place>((p) => p.r + 18).iterations(3))
    .force("x", d3.forceX().strength(tall ? 0.16 : 0.05)).force("y", d3.forceY().strength(tall ? 0.05 : 0.16)).stop().tick(300);
  return places;
}

/**
 * Heroes as clusters, one bubble per island. `waiting` counts the open requests on each island: those bubbles blink.
 * Drag to move around, use the buttons (or pinch) to zoom, click a Hero to chat or an island to message all of it.
 */
export default function AdminHeroMap({ heroes, waiting, tall }: { heroes: Hero[]; waiting: Map<string, number>; tall: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const world = useRef<SVGGElement>(null);
  const zoom = useRef<d3.ZoomBehavior<SVGSVGElement, unknown>>(null);

  const key = heroes.map((h) => `${h.id}:${h.area}`).sort().join() + "|" + [...waiting.keys()].sort().join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const places = useMemo(() => arrange([...heroes].sort((a, b) => a.id - b.id), [...waiting.keys()], tall), [key, tall]);
  const now = new Map(heroes.map((h) => [h.id, h])); // positions are kept; statuses are always the latest

  const x0 = d3.min(places, (p) => p.x! - p.r) ?? 0, x1 = d3.max(places, (p) => p.x! + p.r) ?? 1;
  const y0 = d3.min(places, (p) => p.y! - p.r) ?? 0, y1 = d3.max(places, (p) => p.y! + p.r) ?? 1;

  useEffect(() => {
    const z = d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.6, 5]).clickDistance(4)
      // the wheel and one finger still scroll the page; pinch, or Ctrl/Cmd with the wheel, zooms
      .filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey : e.type.startsWith("touch") ? e.touches.length > 1 : !e.button && e.type !== "dblclick"))
      .on("zoom", (e) => world.current?.setAttribute("transform", e.transform.toString()));
    zoom.current = z;
    d3.select(svg.current!).call(z).style("touch-action", "pan-x pan-y");
  }, []);
  const by = (k: number | null) => {
    const s = d3.select(svg.current!);
    if (k == null) s.call(zoom.current!.transform, d3.zoomIdentity);
    else s.call(zoom.current!.scaleBy, k);
  };

  return (
    <div className="ad-map">
      <div className="zm" role="group" aria-label="Zoom">
        <button onClick={() => by(1.4)} aria-label="Zoom in">+</button>
        <button onClick={() => by(1 / 1.4)} aria-label="Zoom out">−</button>
        <button onClick={() => by(null)}>Show all</button>
      </div>
      <svg ref={svg} viewBox={`${x0 - 12} ${y0 - 12} ${x1 - x0 + 24} ${y1 - y0 + 24}`} aria-label="Heroes grouped by island">
        <g ref={world}>
          {places.map((p) => {
            const n = waiting.get(p.area) ?? 0;
            return (
              <g key={p.area} transform={`translate(${p.x},${p.y})`} className={n ? "pl need" : "pl"}>
                <circle className="bub" r={p.r} />
                {p.dots.map((d) => <line key={d.hero.id} x1={d.px} y1={d.py} x2={d.x} y2={d.y} />)}
                <Link href={p.dots.length ? `/admin/groups?area=${encodeURIComponent(p.area)}` : "/admin"} className="hub" aria-label={`${p.area}: ${p.dots.length} Heroes${n ? `, ${n} waiting for help` : ""}. ${p.dots.length ? "Message them all" : "Open the board"}.`}>
                  <title>{p.dots.length ? `${p.area}: message every Hero here` : `${p.area}: no Heroes yet`}</title>
                  <rect x={-Math.min(p.r, 64)} y={-20} width={Math.min(p.r, 64) * 2} height={40} fill="transparent" />
                  <text y={n ? -2 : 4} className="is">{cut(p.area, 15)}</text>
                  {n > 0 && <text y={13} className="nd">{n === 1 ? "1 needs help" : `${n} need help`}</text>}
                </Link>
                {p.dots.map((d) => {
                  const h = now.get(d.hero.id) ?? d.hero;
                  const state = h.helping ? `helping on ${h.helping.code}` : h.paused ? "paused" : h.linked ? "ready" : "not on Telegram";
                  return (
                    <Link key={h.id} href={`/admin/heroes/${h.id}`} className={`hero ${h.helping ? "busy" : h.linked && !h.paused ? "" : "off"}`}
                      aria-label={`${h.nickname}, ${state}${h.here ? ", on the website now" : ""}${h.unread ? `, ${h.unread} new messages` : ""}`}>
                      <title>{`${h.nickname} · ${state}${h.here ? " · on the website now" : ""}`}</title>
                      <g transform={`translate(${d.x},${d.y})`}>
                        <circle r={22} fill="transparent" />
                        {h.here && <circle className="here" r={13} />}
                        <circle className="dot" r={8} />
                        {h.unread > 0 && <circle className="new" cx={8} cy={-8} r={5} />}
                        <text y={21}>{cut(h.nickname, 10)}</text>
                      </g>
                    </Link>
                  );
                })}
              </g>
            );
          })}
        </g>
      </svg>
      <ul className="lg">
        <li><i className="k" />Ready</li>
        <li><i className="k busy" />Helping someone</li>
        <li><i className="k off" />Not on Telegram, or paused</li>
        <li><i className="k here" />On the website now</li>
        <li><i className="k new" />New message</li>
        <li><i className="k need" />Someone there needs help</li>
      </ul>
    </div>
  );
}
