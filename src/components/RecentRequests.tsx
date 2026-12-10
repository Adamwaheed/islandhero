"use client";
import { useEffect, useState } from "react";
import { ago, api, statusLabel } from "@/lib/client";
import { outcomeText } from "@/lib/outcomes";
import type { PublicFeed, PublicRequest } from "@/lib/queries";

const finished = (r: PublicRequest) => r.status === "done" || r.status === "cancelled";

/** The newest few requests: people waiting come first, then how the last ones ended. */
export default function RecentRequests({ initial }: { initial: PublicFeed }) {
  const [feed, setFeed] = useState(initial);
  useEffect(() => {
    const id = setInterval(() => api<PublicFeed>("/api/requests").then(setFeed).catch(() => {}), 10000);
    return () => clearInterval(id);
  }, []);
  const list = [...feed.requests.slice(0, 3), ...feed.resolved].slice(0, 4);
  if (!list.length) return null;
  return (
    <section className="hm-rec" id="requests" aria-labelledby="rec-h">
      <div className="hm-h"><h2 id="rec-h">Recent requests</h2><a href="/requests">See all</a></div>
      <ul>
        {list.map((r) => (
          <li key={r.code}>
            <a href={`/r/${r.code}`}>
              <span className="t"><b>{r.text}</b><span className={`pill p-${r.status}`}>{statusLabel[r.status]}</span></span>
              {finished(r) && <span>{outcomeText(r)}</span>}
              <span className="muted" suppressHydrationWarning>{r.area}, {ago(finished(r) ? r.doneAt ?? r.createdAt : r.createdAt)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
