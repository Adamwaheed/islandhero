"use client";
import { useEffect, useState } from "react";
import { api, statusLabel } from "@/lib/client";
import type { PublicRequest } from "@/lib/queries";
import Resolution from "./Resolution";

// Maldives time on both the server and the phone, so the page the server sends matches what the browser draws
const MV_CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: "Indian/Maldives", hour: "2-digit", minute: "2-digit" });
const t = (ms: number | null) => (ms ? MV_CLOCK.format(ms) : "");

/**
 * Live tracker for one request; polls every 5 s until it is done.
 * Pass `initial` from the server so the details show at once, even before scripts load on a slow connection.
 */
export default function RequestStatus({ code, initial }: { code: string; initial?: PublicRequest }) {
  const [r, setR] = useState<PublicRequest | null>(initial ?? null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const d = await api<{ request: PublicRequest }>(`/api/requests/${encodeURIComponent(code)}`);
        if (stop) return;
        setR(d.request);
        if (d.request.status !== "done" && d.request.status !== "cancelled") timer = setTimeout(load, 5000);
      } catch (e) {
        if (!stop) setErr((e as Error).message);
      }
    };
    // a finished request sent by the server won't change, so there is nothing to poll for
    if (initial?.status === "done" || initial?.status === "cancelled") return;
    if (initial) timer = setTimeout(load, 5000);
    else load();
    return () => { stop = true; clearTimeout(timer); };
  }, [code, initial]);

  if (err) return <div className="pane"><p className="err">{err}</p></div>;
  if (!r) return <div className="pane"><p className="muted">Loading…</p></div>;

  const finished = r.status === "done" || r.status === "cancelled";
  return (
    <div className="pane">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h3 style={{ fontSize: 22 }}>Request {r.code} {r.status === "done" ? "is resolved" : r.status === "cancelled" ? "is closed" : "is live"}</h3>
        <span className={`pill p-${r.status}`}>{statusLabel[r.status]}</span>
      </div>
      <p className="muted small" style={{ margin: "6px 0 0" }}>“{r.text}” · {r.area}</p>
      <p className="small" style={{ margin: "6px 0 0" }}>
        Type of help: <b>{r.category}</b> <span className="muted">· {r.categoryBy === "ai" ? "sorted by AI" : "sorted automatically"}</span>
      </p>
      {finished && <div style={{ marginTop: 16 }}><Resolution r={r} /></div>}
      <ol className="tl">
        <li className="on">
          <span className="dot" />
          <span><b>Posted and verified</b><br /><span className="muted small">{r.alerted ? `Sent to ${r.alerted} ${r.alerted === 1 ? "Hero" : "Heroes"} on ${r.area} · ` : finished ? "" : `No Heroes on ${r.area} yet. If it is urgent, please call the numbers below · `}{t(r.createdAt)}</span></span>
        </li>
        {(r.hero || !finished) && <li className={r.status === "open" ? "now" : "on"}>
          <span className="dot" />
          <span>
            <b>{r.status === "open" ? "Waiting for a Hero to accept" : `${r.hero} accepted`}</b><br />
            <span className="muted small">{r.status === "open" ? "Keep your phone close." : finished ? t(r.acceptedAt) : `They have your number and will call you · ${t(r.acceptedAt)}`}</span>
          </span>
        </li>}
        <li className={finished ? "on" : r.status === "accepted" ? "now" : ""}>
          <span className="dot" />
          <span><b>{r.status === "done" ? "Resolved" : r.status === "cancelled" ? "Closed" : "Marked done by the Hero"}</b>{r.doneAt ? <><br /><span className="muted small">{t(r.doneAt)}</span></> : null}</span>
        </li>
      </ol>
      <p className="small muted">Keep this link to check later: <a href={`/r/${r.code}`}>/r/{r.code}</a></p>
    </div>
  );
}
