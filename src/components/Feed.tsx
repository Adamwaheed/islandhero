"use client";
import { useEffect, useState } from "react";
import { ago, api, statusLabel } from "@/lib/client";
import type { PublicFeed, PublicRequest } from "@/lib/queries";
import Resolution from "./Resolution";

function Card({ r }: { r: PublicRequest }) {
  const finished = r.status === "done" || r.status === "cancelled";
  return (
    <a className="rq" href={`/r/${r.code}`}>
      <div className="m"><span className="cat">{r.category}</span><span className={`pill p-${r.status}`}>{statusLabel[r.status]}</span></div>
      <div className="t">{r.text}</div>
      {finished && <Resolution r={r} />}
      <div className="m"><span suppressHydrationWarning>{r.area} · {ago(finished ? r.doneAt ?? r.createdAt : r.createdAt)}</span>{!finished && <span>{r.hero || "Phone hidden"}</span>}</div>
    </a>
  );
}

/** Requests that need help now, then how the finished ones were resolved. */
export default function Feed({ initial }: { initial: PublicFeed }) {
  const [feed, setFeed] = useState(initial);
  useEffect(() => {
    const id = setInterval(() => api<PublicFeed>("/api/requests").then(setFeed).catch(() => {}), 10000);
    return () => clearInterval(id);
  }, []);
  const { requests, resolved, helped, closed } = feed;

  return (
    <>
      {requests.length ? <div className="cards">{requests.map((r) => <Card key={r.code} r={r} />)}</div>
        : <p className="muted">No one is waiting for help right now. When someone asks, it shows up here.</p>}
      {resolved.length > 0 && (
        <div id="resolved" className="resolved">
          <h2>How requests were resolved</h2>
          <p className="muted">{helped} {helped === 1 ? "person" : "people"} got help. {closed} {closed === 1 ? "request" : "requests"} closed for another reason.</p>
          <div className="cards">{resolved.map((r) => <Card key={r.code} r={r} />)}</div>
        </div>
      )}
    </>
  );
}
