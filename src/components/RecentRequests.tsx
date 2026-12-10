"use client";
import { useT } from "./Lang";
import { useEffect, useState } from "react";
import { ago, api } from "@/lib/client";
import { outcomeText } from "@/lib/outcomes";
import type { PublicFeed, PublicRequest } from "@/lib/queries";

const finished = (r: PublicRequest) => r.status === "done" || r.status === "cancelled";

/** The newest few requests: people waiting come first, then how the last ones ended. */
export default function RecentRequests({ initial }: { initial: PublicFeed }) {
  const t = useT();
  const [feed, setFeed] = useState(initial);
  useEffect(() => {
    const id = setInterval(() => api<PublicFeed>("/api/requests").then(setFeed).catch(() => {}), 10000);
    return () => clearInterval(id);
  }, []);
  const list = [...feed.requests.slice(0, 3), ...feed.resolved].slice(0, 4);
  if (!list.length) return null;
  return (
    <section className="hm-rec" id="requests" aria-labelledby="rec-h">
      <div className="hm-h"><h2 id="rec-h">{t.x.recentH}</h2><a href="/requests">{t.x.seeAll}</a></div>
      <ul>
        {list.map((r) => (
          <li key={r.code}>
            <a href={`/r/${r.code}`}>
              <span className="t"><b dir="auto">{r.text}</b><span className={`pill p-${r.status}`}>{t.status[r.status]}</span></span>
              {finished(r) && <span>{outcomeText(r)}</span>}
              <span className="muted" suppressHydrationWarning><bdi>{r.area}</bdi> · {ago(finished(r) ? r.doneAt ?? r.createdAt : r.createdAt, t)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
