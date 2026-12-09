"use client";
import { useEffect, useState } from "react";
import { ago, api, statusLabel } from "@/lib/client";
import type { PublicRequest } from "@/lib/queries";

function Card({ r }: { r: PublicRequest }) {
  return (
    <a className="rq" href={`/r/${r.code}`}>
      <div className="m"><span className="cat">{r.category}</span><span className={`pill p-${r.status}`}>{statusLabel[r.status]}</span></div>
      <div className="t">{r.text}</div>
      <div className="m"><span>{r.area} · {ago(r.createdAt)}</span><span>{r.hero || "Phone hidden"}</span></div>
    </a>
  );
}

/** Requests still needing a Hero (or with one on the way) first; finished ones folded away below. */
export default function Feed({ initial }: { initial: PublicRequest[] }) {
  const [list, setList] = useState(initial);
  useEffect(() => {
    const id = setInterval(() => api<{ requests: PublicRequest[] }>("/api/requests").then((d) => setList(d.requests)).catch(() => {}), 10000);
    return () => clearInterval(id);
  }, []);

  if (!list.length) return <p className="muted">No requests yet. When someone asks for help, it shows up here.</p>;
  // waiting for a Hero first, then those with a Hero on the way; newest first within each
  const live = list.filter((r) => r.status === "open").concat(list.filter((r) => r.status === "accepted"));
  const finished = list.filter((r) => r.status === "done" || r.status === "cancelled");
  return (
    <>
      {live.length ? (
        <div className="cards">{live.map((r) => <Card key={r.code} r={r} />)}</div>
      ) : (
        <p className="muted">Nobody is waiting for help right now.</p>
      )}
      {finished.length > 0 && (
        <details className="done-list">
          <summary>Recently completed ({finished.length})</summary>
          <div className="cards">{finished.map((r) => <Card key={r.code} r={r} />)}</div>
        </details>
      )}
    </>
  );
}
