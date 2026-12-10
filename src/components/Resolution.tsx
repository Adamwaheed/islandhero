"use client";
import { useT } from "./Lang";
import { outcomeText } from "@/lib/outcomes";
import type { PublicRequest } from "@/lib/queries";

/** How a finished request ended, for everyone. */
export default function Resolution({ r }: { r: PublicRequest }) {
  const { x } = useT();
  return (
    <div className={`resv ${r.status}`}>
      <span className="l">{x.resolution}</span>
      <b>{r.outcome === "hero" && r.hero ? x.heroHelped(r.hero) : outcomeText(r)}</b>
      {r.outcomeNote && <p dir="auto">{r.outcomeNote}</p>}
    </div>
  );
}
