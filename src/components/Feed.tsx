"use client";
import { useEffect, useState } from "react";
import { ago, api, statusLabel } from "@/lib/client";
import type { PublicRequest } from "@/lib/queries";

export default function Feed({ initial }: { initial: PublicRequest[] }) {
  const [list, setList] = useState(initial);
  useEffect(() => {
    const id = setInterval(() => api<{ requests: PublicRequest[] }>("/api/requests").then((d) => setList(d.requests)).catch(() => {}), 10000);
    return () => clearInterval(id);
  }, []);

  if (!list.length) return <p className="muted">No requests yet. When someone asks for help, it shows up here.</p>;
  return (
    <div className="cards">
      {list.map((r) => (
        <a key={r.code} className="rq" href={`/r/${r.code}`}>
          <div className="m"><span className="cat">{r.category}</span><span className={`pill p-${r.status}`}>{statusLabel[r.status]}</span></div>
          <div className="t">{r.text}</div>
          <div className="m"><span>{r.area} · {ago(r.createdAt)}</span><span>{r.hero || "Phone hidden"}</span></div>
        </a>
      ))}
    </div>
  );
}
