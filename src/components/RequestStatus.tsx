"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { PublicRequest } from "@/lib/queries";
import { useT } from "./Lang";
import Resolution from "./Resolution";

// Maldives time on both server and phone, so the page the server sends matches what the browser draws
const MV_CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: "Indian/Maldives", hour: "2-digit", minute: "2-digit" });
const t = (ms: number | null) => (ms ? MV_CLOCK.format(ms) : "");

/**
 * Live tracker for one request; polls every 5 s until it is done.
 * Pass `initial` from the server so the details show at once, even before scripts load on a slow connection.
 */
export default function RequestStatus({ code, initial }: { code: string; initial?: PublicRequest }) {
  const T = useT();
  const [r, setR] = useState<PublicRequest | null>(initial ?? null);
  const [err, setErr] = useState("");
  // focal point and taskforce numbers of the island council covering this place, if any
  const [councils, setCouncils] = useState<{ council: string; contacts: { kind: string; label: string; pretty: string }[] }[]>([]);
  const area = r?.area;
  useEffect(() => {
    if (!area) return;
    api<{ councils: typeof councils }>(`/api/council/contacts?area=${encodeURIComponent(area)}`).then((d) => setCouncils(d.councils)).catch(() => {});
  }, [area]);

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
  if (!r) return <div className="pane"><p className="muted">{T.common.loading}</p></div>;

  const finished = r.status === "done" || r.status === "cancelled";
  return (
    <div className="pane">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h3 style={{ fontSize: 22 }}>{T.track.title(r.code, r.status)}</h3>
        <span className={`pill p-${r.status}`}>{T.status[r.status]}</span>
      </div>
      <p className="muted small" style={{ margin: "6px 0 0" }}>“<bdi>{r.text}</bdi>” · <bdi>{r.area}</bdi></p>
      <p className="small" style={{ margin: "6px 0 0" }}>
        {T.track.type} <b>{T.cats[r.category] ?? r.category}</b> <span className="muted">· {r.categoryBy === "person" ? T.track.byPerson : r.categoryBy === "ai" ? T.track.byAi : T.track.byKw}</span>
        {!finished && r.urgency && T.ask.urg[r.urgency] && <> · {T.track.soon} <b>{T.ask.urg[r.urgency]}</b></>}
      </p>
      {finished && <div style={{ marginTop: 16 }}><Resolution r={r} /></div>}
      {r.mergedInto && <p className="nudge">↪ {T.track.merged(r.mergedInto)} <a href={`/r/${r.mergedInto}`} dir="ltr">/r/{r.mergedInto}</a></p>}
      {r.status === "open" && r.storm === 1 && <p className="stormnote">🔴 {T.track.storm}</p>}
      {r.status === "open" && !!r.nudged && <p className="nudge">⏰ {T.track.nudge}</p>}
      <ol className="tl">
        <li className="on">
          <span className="dot" />
          <span><b>{T.track.posted}</b><br /><span className="muted small">{r.alerted ? <>{T.track.sentTo(r.alerted)} · </> : finished || r.storm ? "" : <>{T.x.noHeroes(r.area)} · </>}{t(r.createdAt)}</span></span>
        </li>
        {(r.hero || !finished) && <li className={r.status === "open" ? "now" : "on"}>
          <span className="dot" />
          <span>
            <b>{r.status === "open" ? T.track.waiting : T.track.accepted(r.hero ?? "")}</b>{r.heroRole && r.status !== "open" && <span className="muted small"> · {T.roleSelf(T.roles[r.heroRole] ?? r.heroRole)}</span>}<br />
            <span className="muted small">{r.status === "open" ? T.track.keepClose : finished ? t(r.acceptedAt) : `${T.track.willCall} · ${t(r.acceptedAt)}`}</span>
          </span>
        </li>}
        <li className={finished ? "on" : r.status === "accepted" ? "now" : ""}>
          <span className="dot" />
          <span><b>{finished ? T.status[r.status] : T.track.markedDone}</b>{r.doneAt ? <><br /><span className="muted small">{t(r.doneAt)}</span></> : null}</span>
        </li>
      </ol>
      {councils.map((c) => (
        <div key={c.council} className="councilbox">
          <p className="lbl">🏛️ {T.councilBox.h}: <bdi>{c.council}</bdi></p>
          <ul>{c.contacts.map((x) => <li key={x.pretty + x.label}>{x.kind === "focal" ? T.councilBox.focal : T.councilBox.taskforce} · <bdi>{x.label}</bdi> · <a href={`tel:${x.pretty.replace(/\s/g, "")}`} dir="ltr">{x.pretty}</a></li>)}</ul>
        </div>
      ))}
      <p className="small muted">{T.track.keep} <a href={`/r/${r.code}`} dir="ltr">/r/{r.code}</a></p>
    </div>
  );
}
