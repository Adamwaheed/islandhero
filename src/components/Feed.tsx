"use client";
import { useEffect, useState } from "react";
import { ago, api } from "@/lib/client";
import { urgencyRank } from "@/lib/details";
import type { PublicRequest } from "@/lib/queries";
import { useT } from "./Lang";

function Card({ r }: { r: PublicRequest }) {
  const t = useT();
  return (
    <a className="rq" href={`/r/${r.code}`}>
      <div className="m">
        <span className="cat">{t.cats[r.category] ?? r.category}</span>
        <span className="pills">
          {r.urgency && t.urgency[r.urgency] && r.status !== "done" && r.status !== "cancelled" && <span className={`pill urg-${r.urgency}`}>{t.urgency[r.urgency]}</span>}
          <span className={`pill p-${r.status}`}>{t.status[r.status]}</span>
        </span>
      </div>
      <div className="t" dir="auto">{r.text}</div>
      <div className="m"><span><bdi>{r.area}</bdi> · {ago(r.createdAt, t)}</span><span>{r.hero ? <><bdi>{r.hero}</bdi>{r.heroRole && <> · {t.roleSelf(t.roles[r.heroRole] ?? r.heroRole)}</>}</> : t.common.phoneHidden}</span></div>
    </a>
  );
}

/** Requests still needing a Hero (or with one on the way) first; finished ones folded away below. */
export default function Feed({ initial }: { initial: PublicRequest[] }) {
  const t = useT();
  const [list, setList] = useState(initial);
  useEffect(() => {
    const id = setInterval(() => api<{ requests: PublicRequest[] }>("/api/requests").then((d) => setList(d.requests)).catch(() => {}), 10000);
    return () => clearInterval(id);
  }, []);

  if (!list.length) return <p className="muted">{t.feed.empty}</p>;
  // waiting for a Hero first (most urgent first), then those with a Hero on the way; newest first within each
  const byUrgency = (a: PublicRequest, b: PublicRequest) => urgencyRank(a.urgency) - urgencyRank(b.urgency) || b.createdAt - a.createdAt;
  const live = list.filter((r) => r.status === "open").sort(byUrgency).concat(list.filter((r) => r.status === "accepted"));
  const finished = list.filter((r) => r.status === "done" || r.status === "cancelled");
  return (
    <>
      {live.length ? (
        <div className="cards">{live.map((r) => <Card key={r.code} r={r} />)}</div>
      ) : (
        <p className="muted">{t.feed.nobody}</p>
      )}
      {finished.length > 0 && (
        <details className="done-list">
          <summary>{t.feed.done(finished.length)}</summary>
          <div className="cards">{finished.map((r) => <Card key={r.code} r={r} />)}</div>
        </details>
      )}
    </>
  );
}
