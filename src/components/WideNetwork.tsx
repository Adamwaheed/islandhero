"use client";
import dynamic from "next/dynamic";
import { useT } from "./Lang";
import { useEffect, useState } from "react";
import type { NetworkData } from "@/lib/queries";

const HeroNetwork = dynamic(() => import("./HeroNetwork"), { ssr: false });

/** The Hero graph, on wide screens only: phones neither see it nor download it. */
export default function WideNetwork({ initial }: { initial: NetworkData }) {
  const t = useT();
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
          <h2>{t.home.netH}</h2>
          <p className="muted" style={{ fontSize: 18 }}>{t.home.netP}</p>
        </div>
        <HeroNetwork initial={initial} />
      </div>
    </section>
  );
}
