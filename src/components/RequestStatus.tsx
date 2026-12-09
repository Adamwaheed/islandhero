"use client";
import { useEffect, useState } from "react";
import { api, statusLabel } from "@/lib/client";
import type { PublicRequest } from "@/lib/queries";

// Maldives time on both server and phone, so the page the server sends matches what the browser draws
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
    // the server already sent a finished request: nothing will change, so don't poll
    if (initial?.status === "done" || initial?.status === "cancelled") return;
    if (initial) timer = setTimeout(load, 5000);
    else load();
    return () => { stop = true; clearTimeout(timer); };
  }, [code, initial]);

  if (err) return <div className="pane"><p className="err">{err}</p></div>;
  if (!r) return <div className="pane"><p className="muted">Loading…</p></div>;

  return (
    <div className="pane">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h3 style={{ fontSize: 22 }}>Request {r.code} {r.status === "done" ? "is completed" : r.status === "cancelled" ? "was cancelled" : "is live"}</h3>
        <span className={`pill p-${r.status}`}>{statusLabel[r.status]}</span>
      </div>
      <p className="muted small" style={{ margin: "6px 0 0" }}>“{r.text}” · {r.area}</p>
      <p className="small" style={{ margin: "6px 0 0" }}>
        Type of help: <b>{r.category}</b> <span className="muted">· {r.categoryBy === "ai" ? "sorted by AI" : "sorted automatically"}</span>
      </p>
      <ol className="tl">
        <li className="on">
          <span className="dot" />
          <span><b>Posted and verified</b><br /><span className="muted small">Sent to {r.alerted} Heroes on Telegram · {t(r.createdAt)}</span></span>
        </li>
        <li className={r.status === "open" ? "now" : "on"}>
          <span className="dot" />
          <span>
            <b>{r.status === "open" ? "Waiting for a Hero to accept" : `${r.hero} accepted`}</b><br />
            <span className="muted small">{r.status === "open" ? "Keep your phone close." : `They have your number and will call you · ${t(r.acceptedAt)}`}</span>
          </span>
        </li>
        <li className={r.status === "done" ? "on" : r.status === "accepted" ? "now" : ""}>
          <span className="dot" />
          <span><b>{r.status === "done" ? "Completed" : "Marked done by the Hero"}</b>{r.doneAt ? <><br /><span className="muted small">{t(r.doneAt)}</span></> : null}</span>
        </li>
      </ol>
      <p className="small muted">Keep this link to check later: <a href={`/r/${r.code}`}>/r/{r.code}</a></p>
    </div>
  );
}
