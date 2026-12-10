"use client";
import Link from "next/link";
import { useState } from "react";
import type { AdminRequest } from "@/lib/admin";
import { ago } from "@/lib/client";
import type { HeroAlertInfo } from "@/lib/dispatch";
import { useAdmin } from "./AdminShell";
import { call } from "./shared";

function status(h: HeroAlertInfo) {
  if (h.viewing) return <span className="ad-on">Viewing now</span>;
  if (h.declined) return "Said not possible";
  if (h.seenAt) return `Opened it ${ago(h.seenAt)}`;
  if (h.sentAt) return `Sent ${ago(h.sentAt)}, details not opened`;
  return h.busy ? "Helping someone else" : "Not asked yet";
}

/** Who could help with a waiting request, what they have done with the alert, and buttons to ask them again. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function AdminHeroes({ request: r, heroes, onChange }: { request: AdminRequest; heroes: HeroAlertInfo[]; onChange: (detail: any) => void }) {
  const { say } = useAdmin();
  const [busy, setBusy] = useState(false);
  const post = async (body: object, done: string) => {
    setBusy(true);
    try {
      onChange(await call(`/api/admin/requests/${r.id}/alert`, { method: "POST", body: JSON.stringify(body) }));
      say(done);
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const running = r.relayNextAt != null;
  const free = heroes.filter((h) => !h.busy && !h.declined).length;
  const start = () => {
    if (confirm(`Ask up to ${free} Hero${free === 1 ? "" : "es"} one by one, 2 minutes apart, until someone accepts?`)) post({ relay: "start" }, "Asking Heroes one by one");
  };

  return (
    <section className="ad-box">
      <div className="ad-hh">
        <h2 className="big">Heroes who could help</h2>
        {running
          ? <button className="btn ghost" disabled={busy} onClick={() => post({ relay: "stop" }, "Stopped asking")}>Stop asking</button>
          : free > 0 && <button className="btn" disabled={busy} onClick={start}>Ask one by one</button>}
      </div>
      {running && <p role="status"><b>Asking one by one.</b> The next Hero is asked 2 minutes after the last, until someone accepts.</p>}
      {!heroes.length ? <p className="muted">No Hero on Telegram in {r.area} or its atoll yet. Try calling, or ask more people to join.</p> : (
        <>
          <ul className="ad-hl">
            {heroes.map((h) => (
              <li key={h.id}>
                <div><b><Link href={`/admin/heroes/${h.id}`}>{h.nickname}</Link></b><span className="muted">{h.nearby ? `${h.area} (nearby) · ` : ""}{status(h)}</span></div>
                <button className="btn ghost" disabled={busy} onClick={() => post({ heroId: h.id }, `Sent to ${h.nickname}`)} aria-label={`${h.sentAt ? "Send again" : "Send"} to ${h.nickname}`}>{h.sentAt ? "Send again" : "Send"}</button>
              </li>
            ))}
          </ul>
          <p className="muted">Telegram doesn’t say when a message is read. “Opened” and “Viewing now” count once a Hero taps See details.</p>
        </>
      )}
    </section>
  );
}
