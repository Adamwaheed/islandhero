"use client";
import Link from "next/link";
import { useState } from "react";
import type { AdminRequest } from "@/lib/admin";
import { ago } from "@/lib/client";
import AdminOnline from "./AdminOnline";
import { useAdmin } from "./AdminShell";
import { useFilters } from "./filters";
import { since, STATUSES, type Status } from "./shared";

/** Drag a card to another column to change its status; click it for the details and chat. */
export default function AdminBoard() {
  const { rows, move, archive } = useAdmin();
  const board = rows.filter((r) => !r.archivedAt && !r.removedAt);
  const { shown, inputs } = useFilters(board);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<Status | null>(null);
  const [tab, setTab] = useState<Status>("open"); // phones show one column at a time

  const by = (k: Status) => {
    const list = shown.filter((r) => r.status === k);
    return k === "open" ? list.sort((a, b) => a.createdAt - b.createdAt) : list; // longest wait first
  };
  const waiting = board.filter((r) => r.status === "open");
  const oldest = waiting.reduce<AdminRequest | null>((o, r) => (!o || r.createdAt < o.createdAt ? r : o), null);

  const clear = (k: Status) => {
    const n = board.filter((r) => r.status === k).length;
    if (confirm(`Remove all ${n} ${k === "done" ? "done" : "closed"} request${n === 1 ? "" : "s"} from the board? They are kept in All requests, under Show archived.`))
      archive({ clear: k }, (c) => `${c} request${c === 1 ? "" : "s"} removed from the board`);
  };

  return (
    <>
      <div className="ad-top">
        <div>
          <h1>{!waiting.length ? "No one is waiting" : waiting.length === 1 ? "1 person needs a Hero" : `${waiting.length} people need a Hero`}</h1>
          {oldest && <p suppressHydrationWarning>{waiting.length > 1 ? "The longest wait is" : "Waiting"} {since(oldest.createdAt)}, in {oldest.area}.</p>}
        </div>
        <div className="ad-tools">{inputs}</div>
      </div>
      <AdminOnline />
      <div className="ad-tabs" role="group" aria-label="Status">
        {STATUSES.map((s) => <button key={s.key} aria-pressed={tab === s.key} onClick={() => setTab(s.key)}>{s.title} {by(s.key).length}</button>)}
      </div>
      <div className="ad-board">
        {STATUSES.map((s) => {
          const list = by(s.key);
          const finished = s.key === "done" || s.key === "cancelled";
          return (
            <section key={s.key} aria-label={s.title} className={`ad-col c-${s.key} ${over === s.key ? "over" : ""} ${tab === s.key ? "tab" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setOver(s.key); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === s.key ? null : o)); }}
              onDrop={(e) => { e.preventDefault(); setOver(null); if (drag != null && rows.find((r) => r.id === drag)?.status !== s.key) move(drag, s.key); setDrag(null); }}>
              <header>
                <h2>{s.title}</h2><b>{list.length}</b>
                {finished && list.length > 0 && <button onClick={() => clear(s.key)}>Clear</button>}
              </header>
              {list.map((r) => (
                <article key={r.id} className={`ad-card ${drag === r.id ? "drag" : ""}`} draggable
                  onDragStart={(e) => { setDrag(r.id); e.dataTransfer.setData("text/plain", r.code); }}
                  onDragEnd={() => { setDrag(null); setOver(null); }}>
                  <Link href={`/admin/requests/${r.id}`} draggable={false}>
                    {finished ? (
                      <>
                        <strong className="one">{r.text}</strong>
                        <span className="m" suppressHydrationWarning>{r.area} · {ago(r.doneAt ?? r.createdAt)}</span>
                      </>
                    ) : (
                      <>
                        <span className="h">
                          <span className={s.key === "open" ? "wait" : "m"} suppressHydrationWarning>{s.key === "open" ? `Waiting ${since(r.createdAt)}` : `Accepted ${ago(r.acceptedAt ?? r.createdAt)}`}</span>
                          <span className="m">{r.code}</span>
                        </span>
                        <strong>{r.text}</strong>
                        {r.adminChatAt && r.lastSender === "requester" && <span className="rep">New reply in chat</span>}
                        {s.key === "open" && r.viewing > 0 && <span className="rep see">{r.viewing} Hero{r.viewing === 1 ? "" : "es"} viewing now</span>}
                        {s.key === "open" && r.relayNextAt && <span className="m">Asking Heroes one by one</span>}
                        <span className="m">{r.category} · {r.area}{r.messages > 0 && ` · ${r.messages} message${r.messages === 1 ? "" : "s"}`}</span>
                        {s.key === "open"
                          ? <span className="m al">{r.alerted} Hero{r.alerted === 1 ? "" : "es"} alerted{r.declined > 0 && ` · ${r.declined} said not possible`}</span>
                          : r.hero && <span className="he"><i aria-hidden="true">{r.hero.slice(0, 1).toUpperCase()}</i>{r.hero}, {r.heroArea}</span>}
                      </>
                    )}
                  </Link>
                  {finished && (
                    <button className="ad-x" title="Remove from board" aria-label={`Remove ${r.code} from board`}
                      onClick={() => archive({ ids: [r.id], archived: true }, () => `${r.code} removed from the board`)}>✕</button>
                  )}
                </article>
              ))}
              {!list.length && <p className="ad-none">Nothing here</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
