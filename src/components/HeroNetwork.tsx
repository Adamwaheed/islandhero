"use client";
import * as d3 from "d3";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { NetworkData } from "@/lib/queries";
import { useLang, useT } from "./Lang";

/** The page is in a right-to-left language (Dhivehi): the headline sits on the right, so the drawing keeps left. */
const isRtl = () => typeof document !== "undefined" && document.documentElement.dir === "rtl";

/*
 * Disjoint force-directed graph: one cluster per location, no links between locations.
 * Each location's hub is held in its own slot of the panel so clusters never pile up on narrow screens.
 * Polls /api/network every 8 s and adds new Heroes without restarting the layout.
 */
const PAL = ["#3cc6c2", "#ff9f6b", "#f2c94c", "#8fb3ff", "#c99cff", "#7ee081", "#ff8fb1", "#9be7ff"];

type N = d3.SimulationNodeDatum & {
  id: string; hub: boolean; group: string; label: string;
  linked?: boolean; helping?: boolean; alertedAt?: number | null; waiting?: boolean;
};
type L = d3.SimulationLinkDatum<N>;

/**
 * variant "panel" (default): the dark card with counts and a legend.
 * variant "banner": just the graph, filling its parent (the /hero page banner). On wide screens the clusters keep to
 * the right ~55% so the headline on the left stays clear (the left ~55% in Dhivehi, where the headline is on the right); `waiting` adds places with no Hero yet as dashed rings.
 */
export default function HeroNetwork({ initial, variant = "panel", waiting = [] }: { initial: NetworkData; variant?: "panel" | "banner"; waiting?: string[] }) {
  const banner = variant === "banner";
  const t = useT();
  const tRef = useRef(t); // the drawing code runs outside React renders, so it reads the words from here
  tRef.current = t;
  const [data, setData] = useState(initial);
  const me = useRef<number | null>(null);
  const pending = useRef(new Set<string>()); // places where someone is waiting: their clusters blink
  const box = useRef<HTMLDivElement>(null);
  const state = useRef<{ nodes: N[]; links: L[]; byId: Map<string, N>; sim?: d3.Simulation<N, L>; redraw?: () => void; tune?: () => void }>({
    nodes: [], links: [], byId: new Map(),
  });

  useEffect(() => {
    const refresh = () => api<NetworkData>("/api/network").then(setData).catch(() => {});
    const id = setInterval(refresh, 8000);
    // JoinHero announces a new Hero so we can ring them and refresh at once
    const onJoined = (e: Event) => { me.current = (e as CustomEvent<number>).detail; refresh(); };
    window.addEventListener("ehee:joined", onJoined);
    return () => { clearInterval(id); window.removeEventListener("ehee:joined", onJoined); };
  }, []);

  // build the SVG and simulation once
  useEffect(() => {
    const el = box.current!;
    const svg = d3.select(el).append("svg");
    const gL = svg.append("g"), gN = svg.append("g"), gT = svg.append("g");
    const s = state.current;
    let W = 600, H = 400;
    const areasRef = () => [...new Set(s.nodes.filter((n) => n.hub).map((n) => n.group))];
    const color = (g: string) => PAL[Math.max(0, areasRef().indexOf(g)) % PAL.length];

    const slot = (g: string): [number, number] => {
      const areas = areasRef(), i = Math.max(0, areas.indexOf(g));
      // banner on a wide screen: keep clusters in the right part, clear of the headline (left part in Dhivehi)
      const x0 = banner && W >= 900 ? 0.44 : 0, RW = W * (1 - x0);
      const cols = RW >= 900 ? 4 : RW >= 560 ? 3 : 2, rows = Math.max(1, Math.ceil(areas.length / cols));
      const c = i % cols, r = Math.floor(i / cols), off = (r % 2 ? 0.18 : -0.18) * (cols >= 3 ? 1 : 0.5);
      const fxLtr = x0 + ((c + 0.5 + off) / cols) * (1 - x0); // 0..1 across the whole width
      const fx = isRtl() ? 1 - fxLtr : fxLtr; // mirrored when the page reads right to left
      return [(fx - 0.5) * W, ((r + 0.5) / rows - 0.5) * (H - 40) + 14];
    };

    // d3's default link strength: 1 / min(degree of either end)
    const count = (n: N) => Math.max(1, s.links.filter((l) => l.source === n || l.target === n || (l.source as N).id === n.id || (l.target as N).id === n.id).length);
    const sim = d3.forceSimulation<N, L>()
      .force("link", d3.forceLink<N, L>().id((d) => d.id))
      .force("charge", d3.forceManyBody<N>().distanceMax(140))
      .force("collide", d3.forceCollide<N>())
      .force("x", d3.forceX<N>())
      .force("y", d3.forceY<N>());
    s.sim = sim;

    const tune = () => {
      const r = el.getBoundingClientRect();
      W = r.width; H = r.height;
      svg.attr("viewBox", [-W / 2, -H / 2, W, H].join(" "));
      if (banner) {
        // Observable's "disjoint force-directed graph": default link and charge forces, and forceX/forceY pulling every
        // component toward one centre so the separate clusters float together. On a wide screen that centre sits to
        // the right of the headline (to its left in Dhivehi, where the headline is on the right).
        const cx = W >= 900 ? (isRtl() ? -1 : 1) * W * 0.22 : 0;
        (sim.force("link") as d3.ForceLink<N, L>).distance(30).strength((l) => 1 / Math.min(count(l.source as N), count(l.target as N)));
        (sim.force("charge") as d3.ForceManyBody<N>).strength(-30).distanceMax(Infinity);
        (sim.force("collide") as d3.ForceCollide<N>).radius(0);
        (sim.force("x") as d3.ForceX<N>).x(cx).strength(0.1);
        (sim.force("y") as d3.ForceY<N>).y(0).strength(0.1);
        sim.alpha(0.6).restart();
        return;
      }
      const S = Math.max(0.6, Math.min(1, W / 680));
      (sim.force("link") as d3.ForceLink<N, L>).distance((l) => ((l.target as N).hub || (l.source as N).hub ? 34 : 26) * S).strength(0.9);
      (sim.force("charge") as d3.ForceManyBody<N>).strength((d) => (d.hub ? -260 : -45) * S * S);
      (sim.force("collide") as d3.ForceCollide<N>).radius((d) => (d.hub ? 22 : 9) * Math.max(0.8, S));
      (sim.force("x") as d3.ForceX<N>).x((d) => slot(d.group)[0]).strength((d) => (d.hub ? 0.25 : 0.06));
      (sim.force("y") as d3.ForceY<N>).y((d) => slot(d.group)[1]).strength((d) => (d.hub ? 0.25 : 0.06));
      sim.alpha(0.4).restart();
    };

    const drag = d3.drag<SVGGElement, N>()
      .on("start", (e, d) => { if (!e.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
      .on("drag", (e, d) => { d.fx = e.x; d.fy = e.y; })
      .on("end", (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; });

    let linkSel = gL.selectAll<SVGLineElement, L>("line");
    let nodeSel = gN.selectAll<SVGGElement, N>("g");
    let labelSel = gT.selectAll<SVGTextElement, N>("text");

    s.redraw = () => {
      linkSel = gL.selectAll<SVGLineElement, L>("line").data(s.links).join("line");
      nodeSel = gN.selectAll<SVGGElement, N>("g").data(s.nodes, (d) => d.id).join((en) => {
        const g = en.append("g");
        g.append("circle");
        g.append("title");
        return g;
      }).call(drag);
      const nowMs = Date.now();
      nodeSel
        .attr("class", (d) => [d.hub ? "hub" : "", d.waiting ? "waiting" : "", !d.hub && !d.linked ? "unlinked" : "", pending.current.has(d.group) ? "pend" : "", d.helping ? "helping" : "",
          !d.helping && d.alertedAt && nowMs - d.alertedAt < 60000 ? "alert" : "", d.id === `h${me.current}` && !d.helping ? "me" : ""].join(" "));
      if (banner)
        // as in the sample: every node a small dot coloured by its group, with a white ring
        nodeSel.select("circle").attr("r", 5).style("fill", (d) => color(d.group)).style("stroke", "#fff").style("stroke-width", 1.5);
      else
        nodeSel.select("circle").attr("r", (d) => (d.waiting ? 14 : d.hub ? 9 : 6)).attr("fill", (d) => (d.hub ? "#1b2430" : color(d.group)))
          .style("stroke", (d) => (d.hub ? color(d.group) : null));
      // in a blinking cluster a coral pulse also hops from dot to dot, one after another
      const size = d3.rollup(s.nodes, (v) => v.length, (d) => d.group), seen = new Map<string, number>();
      nodeSel.each(function (d) {
        const i = seen.get(d.group) ?? 0;
        seen.set(d.group, i + 1);
        d3.select(this).style("--hop-at", `${i * 0.5}s`).style("--hop-all", `${Math.max(3, size.get(d.group)! * 0.5)}s`)
          .style("--dot", !banner && d.hub ? "#1b2430" : color(d.group)).style("--rim", banner ? "#fff" : d.hub ? color(d.group) : "#1b2430");
      });
      nodeSel.select("title").text((d) => banner ? "" : (d.waiting ? `${d.label} · ${tRef.current.net.waitingFirst}` : d.hub ? `${d.label} · ${tRef.current.net.count(s.nodes.filter((m) => !m.hub && m.group === d.group).length)}` : `${d.label} · ${d.group}${d.linked ? "" : ` · ${tRef.current.net.notOnTg}`}`));
      labelSel = gT.selectAll<SVGTextElement, N>("text").data(banner ? [] : s.nodes.filter((d) => d.hub), (d) => d.id).join("text")
        .attr("text-anchor", "middle").attr("class", (d) => (d.waiting ? "wl" : null)).text((d) => d.label);
      sim.nodes(s.nodes);
      (sim.force("link") as d3.ForceLink<N, L>).links(s.links);
      tune();
    };

    // ---- banner hover: the cluster under the pointer eases in (zooms a little), the rest fade, and its name rises in
    let hov: string | null = null, z = 0, anim: d3.Timer | null = null;
    const tip = svg.append("g").attr("class", "ctip").style("pointer-events", "none").style("opacity", 0);
    const tipName = tip.append("text").attr("class", "cn").attr("text-anchor", "middle");
    const tipSub = tip.append("text").attr("class", "cs").attr("text-anchor", "middle").attr("dy", 18);
    let near: N | null = null;
    const heroes = (n: number, g: string) => tRef.current.net.count(n) + (pending.current.has(g) ? ` · ${tRef.current.x.needNow}` : "");
    const centre = (g: string) => {
      const m = s.nodes.filter((n) => n.group === g);
      return [d3.mean(m, (n) => n.x!) ?? 0, d3.mean(m, (n) => n.y!) ?? 0, m] as const;
    };
    const render = () => {
      const k = 1 + 0.28 * z;
      const [cx, cy, mem] = hov ? centre(hov) : [0, 0, [] as N[]];
      const P = (d: N): [number, number] => (hov && d.group === hov ? [cx + (d.x! - cx) * k, cy + (d.y! - cy) * k] : [d.x!, d.y!]);
      linkSel.attr("x1", (d) => P(d.source as N)[0]).attr("y1", (d) => P(d.source as N)[1]).attr("x2", (d) => P(d.target as N)[0]).attr("y2", (d) => P(d.target as N)[1])
        .style("opacity", (d) => (hov && (d.source as N).group !== hov ? 1 - 0.75 * z : 1));
      nodeSel.attr("transform", (d) => `translate(${P(d)})`).style("opacity", (d) => (hov && d.group !== hov ? 1 - 0.7 * z : 1));
      nodeSel.select("circle").attr("r", (d) => (hov && d.group === hov ? 5 + 2 * z + (d === near ? 2 * z : 0) : 5));
      if (hov && mem.length) {
        const top = d3.min(mem, (n) => P(n)[1])! - 34 - 8 * (1 - z);
        tip.attr("transform", `translate(${cx},${top})`).style("opacity", z);
      } else tip.style("opacity", z);
    };
    const ease = (to: number) => {
      anim?.stop();
      const from = z, t0 = performance.now(), dur = 380;
      anim = d3.timer(() => {
        const t = Math.min(1, (performance.now() - t0) / dur);
        z = from + (to - from) * (to > from ? d3.easeCubicOut(t) : d3.easeCubicIn(t));
        if (to === 0 && t === 1) hov = null;
        render();
        if (t === 1) anim!.stop();
      });
    };
    const setHover = (g: string | null, n: N | null) => {
      const changedNear = n !== near;
      near = n;
      if (g && g !== hov) {
        hov = g; z = Math.min(z, 0.15);
        const cnt = s.nodes.filter((m) => !m.hub && m.group === g).length;
        tipName.text(g);
        tipSub.text(heroes(cnt, g));
        ease(1);
      } else if (!g && hov) ease(0);
      if (g && n && !n.hub) tipSub.text(n.label);
      else if (g && changedNear) { const cnt = s.nodes.filter((m) => !m.hub && m.group === g).length; tipSub.text(heroes(cnt, g)); }
      if (changedNear) render();
    };
    if (banner) {
      svg.on("pointermove", (e) => {
        const [px, py] = d3.pointer(e);
        let best: N | null = null, bd = Infinity;
        for (const n of s.nodes) { const dd = (n.x! - px) ** 2 + (n.y! - py) ** 2; if (dd < bd) { bd = dd; best = n; } }
        const reach = hov && best && best.group === hov ? 70 : 42; // a little sticky once a cluster is open
        if (best && bd < reach * reach) setHover(best.group, bd < 144 ? best : null);
        else setHover(null, null);
      }).on("pointerleave", () => setHover(null, null));
    }

    sim.on("tick", () => {
      const mx = W / 2 - 16, my = H / 2 - 16;
      for (const d of s.nodes) { d.x = Math.max(-mx, Math.min(mx, d.x ?? 0)); d.y = Math.max(-my + 18, Math.min(my, d.y ?? 0)); }
      if (banner) return render();
      linkSel.attr("x1", (d) => (d.source as N).x!).attr("y1", (d) => (d.source as N).y!).attr("x2", (d) => (d.target as N).x!).attr("y2", (d) => (d.target as N).y!);
      nodeSel.attr("transform", (d) => `translate(${d.x},${d.y})`);
      labelSel.attr("x", (d) => d.x!).attr("y", (d) => (d.waiting ? d.y! + 30 : d.y! - 16));
    });

    s.tune = tune; // re-run when the language changes (below), so the dots drift to the other side
    const ro = new ResizeObserver(tune);
    ro.observe(el);
    return () => { ro.disconnect(); sim.stop(); anim?.stop(); svg.remove(); };
  }, []);

  // switching between English and Dhivehi mirrors the page without remounting: move the clusters to the free side
  const lang = useLang();
  useEffect(() => {
    // the new dir="rtl"/"ltr" is on <html> once React has rendered, so wait a frame before measuring
    const id = requestAnimationFrame(() => state.current.tune?.());
    return () => cancelAnimationFrame(id);
  }, [lang]);

  // merge data into the graph
  useEffect(() => {
    const s = state.current;
    pending.current = new Set(data.pending);
    for (const a of data.areas) {
      const had = s.byId.get(`a:${a}`);
      if (had) { had.waiting = false; continue; }
      const n: N = { id: `a:${a}`, hub: true, group: a, label: a };
      s.nodes.push(n); s.byId.set(n.id, n);
    }
    for (const a of banner ? [] : waiting) {
      if (data.areas.includes(a) || s.byId.has(`a:${a}`)) continue;
      const n: N = { id: `a:${a}`, hub: true, waiting: true, group: a, label: a };
      s.nodes.push(n); s.byId.set(n.id, n);
    }
    for (const h of data.heroes) {
      const id = `h${h.id}`;
      const existing = s.byId.get(id);
      if (existing) { Object.assign(existing, { linked: h.linked, helping: h.helping, alertedAt: h.alertedAt }); continue; }
      const hub = s.byId.get(`a:${h.area}`);
      if (!hub) continue;
      const mates = s.nodes.filter((m) => !m.hub && m.group === h.area);
      const n: N = { id, hub: false, group: h.area, label: h.nickname, linked: h.linked, helping: h.helping, alertedAt: h.alertedAt,
        x: hub.x != null ? hub.x + (Math.random() - 0.5) * 30 : undefined, y: hub.y != null ? hub.y + (Math.random() - 0.5) * 30 : undefined };
      s.nodes.push(n); s.byId.set(id, n);
      const comp = [hub, ...mates], k = mates.length;
      s.links.push({ source: id, target: comp[k < 3 ? 0 : (k * 7 + 3) % comp.length].id });
      if (k > 4 && k % 4 === 1) s.links.push({ source: id, target: comp[(k * 5 + 1) % comp.length].id });
    }
    s.redraw?.();
  }, [data, waiting]);

  if (banner)
    return <div className="fig banner" ref={box} dir="ltr" aria-label={t.net.bannerLabel} />;

  return (
    <div className="cl">
      <div className="hd">
        <div className="st">
          <span><b>{data.heroes.length}</b>{t.net.heroes(data.heroes.length)}</span>
          <span><b>{data.areas.length}</b>{t.net.locations(data.areas.length)}</span>
          <span><b>{data.open}</b>{t.net.open}</span>
          <span><b>{Math.max(1, data.online)}</b>{t.x.hereNow}</span>
        </div>
      </div>
      <div className="fig" ref={box} dir="ltr" aria-label={t.net.label}>
        {!data.heroes.length && <div className="empty" dir="auto">{t.net.empty}</div>}
      </div>
      <div className="leg">
        {data.areas.map((a, i) => <span key={a}><i style={{ background: PAL[i % PAL.length] }} /><bdi>{a}</bdi></span>)}
        {data.areas.some((a) => data.pending.includes(a)) && <span><i className="blink" />{t.x.blink}</span>}
        <span><i style={{ background: "#1b2430", boxShadow: "0 0 0 2px #ff5a6b" }} />{t.net.alerted}</span>
        <span><i style={{ background: "#fff", boxShadow: "0 0 0 2px #3cc6c2" }} />{t.net.helping}</span>
      </div>
    </div>
  );
}
