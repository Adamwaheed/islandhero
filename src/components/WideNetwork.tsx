"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { NetworkData } from "@/lib/queries";

const HeroNetwork = dynamic(() => import("./HeroNetwork"), { ssr: false });

/** The Hero graph, on wide screens only: phones neither see it nor download it. */
export default function WideNetwork({ initial }: { initial: NetworkData }) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const m = matchMedia("(min-width: 901px)");
    const set = () => setWide(m.matches);
    set();
    m.addEventListener("change", set);
    return () => m.removeEventListener("change", set);
  }, []);
  if (!wide) return null;
  return (
    <section className="band" id="network">
      <div className="wrap netb">
        <div>
          <h2>Heroes, connected</h2>
          <p className="muted" style={{ fontSize: 18 }}>Every dot is a Hero, grouped by island. A blinking group means someone there needs help. Drag the dots to play with them.</p>
        </div>
        <HeroNetwork initial={initial} />
      </div>
    </section>
  );
}
