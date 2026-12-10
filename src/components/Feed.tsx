"use client";
import { useEffect, useState } from "react";
import { ago, api } from "@/lib/client";
import type { PublicFeed, PublicRequest } from "@/lib/queries";
import { useT } from "./Lang";
import Resolution from "./Resolution";

function Card({ r }: { r: PublicRequest }) {
  const t = useT();
  const finished = r.status === "done" || r.status === "cancelled";
  return (
    <a className="rq" href={`/r/${r.code}`}>
      <div className="m">
        <span className="cat">{t.cats[r.category] ?? r.category}</span>
        <span className="pills">
          {!finished && r.urgency && t.urgency[r.urgency] && <span className={`pill urg-${r.urgency}`}>{t.urgency[r.urgency]}</span>}
          <span className={`pill p-${r.status}`}>{t.status[r.status]}</span>
        </span>
      </div>
      <div className="t" dir="auto">{r.text}</div>
      {finished && <Resolution r={r} />}
      <div className="m">
        <span suppressHydrationWarning><bdi>{r.area}</bdi> · {ago(finished ? r.doneAt ?? r.createdAt : r.createdAt, t)}</span>
        {!finished && <span>{r.hero ? <><bdi>{r.hero}</bdi>{r.heroRole && <> · {t.roleSelf(t.roles[r.heroRole] ?? r.heroRole)}</>}</> : t.common.phoneHidden}</span>}
      </div>
    </a>
  );
}

/** Requests that need help now (the most urgent first), then how the finished ones were resolved. */
export default function Feed({ initial }: { initial: PublicFeed }) {
  const t = useT();
  const [feed, setFeed] = useState(initial);
  useEffect(() => {
    const id = setInterval(() => api<PublicFeed>("/api/requests").then(setFeed).catch(() => {}), 10000);
    return () => clearInterval(id);
  }, []);
  const { requests, resolved, helped, closed } = feed;

  return (
    <>
      {requests.length ? <div className="cards">{requests.map((r) => <Card key={r.code} r={r} />)}</div>
        : <p className="muted">{t.feed.nobody}</p>}
      {resolved.length > 0 && (
        <div id="resolved" className="resolved">
          <h2>{t.x.resolvedH}</h2>
          <p className="muted">{t.x.resolvedP(helped, closed)}</p>
          <div className="cards">{resolved.map((r) => <Card key={r.code} r={r} />)}</div>
        </div>
      )}
    </>
  );
}
