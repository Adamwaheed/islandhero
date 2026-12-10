"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ago } from "@/lib/client";
import type { AdminRequest } from "@/lib/admin";

type Msg = { id: number; sender: "requester" | "hero" | "system"; body: string; createdAt: number };
type Status = "open" | "accepted" | "done" | "cancelled";

const COLS: { key: Status; title: string; hint: string }[] = [
  { key: "open", title: "Waiting", hint: "No Hero yet" },
  { key: "accepted", title: "In progress", hint: "A Hero is helping" },
  { key: "done", title: "Done", hint: "Completed" },
  { key: "cancelled", title: "Closed", hint: "Closed by admin" },
];
const LABEL: Record<string, string> = { open: "Waiting", accepted: "In progress", done: "Done", cancelled: "Closed" };
const when = (t: number | null) => (t ? new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const pretty = (p: string | null) => (p ? p.replace(/^\+960(\d{3})(\d{4})$/, "+960 $1 $2") : "—");

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Something went wrong.");
  return data as T;
}

/** Jira-style board of every request: drag a card to another column to change its status; click it for the details and chat. */
export default function AdminBoard({ initial, me }: { initial: AdminRequest[]; me: string }) {
  const [rows, setRows] = useState(initial);
  const [q, setQ] = useState("");
  const [area, setArea] = useState("");
  const [cat, setCat] = useState("");
  const [view, setView] = useState<"board" | "list">("board");
  const [sel, setSel] = useState<number | null>(null);
  const [detail, setDetail] = useState<{ request: AdminRequest; messages: Msg[] } | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<Status | null>(null);
  const [toast, setToast] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [, tick] = useState(0);

  const load = useCallback(() => call<{ requests: AdminRequest[] }>("/api/admin/requests").then((d) => setRows(d.requests)).catch(() => {}), []);
  useEffect(() => {
    const a = setInterval(load, 5000), b = setInterval(() => tick((n) => n + 1), 30000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [load]);

  useEffect(() => {
    if (sel == null) { setDetail(null); return; }
    let live = true;
    const get = () => call<{ request: AdminRequest; messages: Msg[] }>(`/api/admin/requests/${sel}`).then((d) => live && setDetail(d)).catch(() => {});
    get();
    const id = setInterval(get, 3000);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setSel(null);
    window.addEventListener("keydown", esc);
    return () => { live = false; clearInterval(id); window.removeEventListener("keydown", esc); };
  }, [sel]);

  const say = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3500); };

  const move = async (id: number, status: Status) => {
    const before = rows.find((r) => r.id === id);
    if (!before || before.status === status) return;
    if (status === "open" && before.heroId && !confirm(`Reopen ${before.code}? ${before.hero} is unassigned and the Heroes on ${before.area} are alerted again.`)) return;
    if (status === "cancelled" && !confirm(`Close ${before.code}? Heroes can no longer accept it.`)) return;
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status } : r)));
    try {
      const d = await call<{ request: AdminRequest; messages: Msg[] }>(`/api/admin/requests/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setRows((rs) => rs.map((r) => (r.id === id ? d.request : r)));
      if (sel === id) setDetail(d);
      say(`${d.request.code} moved to ${LABEL[status]}`);
    } catch (e) {
      setRows((rs) => rs.map((r) => (r.id === id ? before : r)));
      say((e as Error).message);
    }
  };

  const archive = async (body: { ids?: number[]; archived?: boolean; clear?: Status }, msg: (n: number) => string) => {
    try {
      const d = await call<{ changed: number; requests: AdminRequest[] }>("/api/admin/requests", { method: "POST", body: JSON.stringify(body) });
      setRows(d.requests);
      if (sel != null && body.archived !== false && body.ids?.includes(sel)) setSel(null);
      say(msg(d.changed));
    } catch (e) {
      say((e as Error).message);
    }
  };
  const clearColumn = (k: Status) => {
    const n = rows.filter((r) => r.status === k && !r.archivedAt).length;
    if (n && confirm(`Remove all ${n} ${k === "done" ? "done" : "closed"} request${n === 1 ? "" : "s"} from the board? They are kept under Show archived.`))
      archive({ clear: k }, (c) => `${c} request${c === 1 ? "" : "s"} removed from the board`);
  };

  const areas = useMemo(() => [...new Set(rows.map((r) => r.area))].sort(), [rows]);
  const cats = useMemo(() => [...new Set(rows.map((r) => r.category))].sort(), [rows]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) =>
      (showArchived || !r.archivedAt) && (!area || r.area === area) && (!cat || r.category === cat) &&
      (!s || [r.code, r.text, r.area, r.hero ?? "", r.phone].some((v) => v.toLowerCase().includes(s))));
  }, [rows, q, area, cat, showArchived]);
  const archivedCount = rows.filter((r) => r.archivedAt).length;
  const by = (k: Status) => shown.filter((r) => r.status === k);
  const today = rows.filter((r) => Date.now() - r.createdAt < 86400000).length;

  return (
    <main className="adm">
      <div className="adm-top">
        <div>
          <h1>Requests</h1>
          <p className="muted small">{rows.length} in all · {today} in the last 24 h · signed in as {me}</p>
        </div>
        <div className="adm-tools">
          <input className="adm-q" placeholder="Search code, need, island, Hero, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={area} onChange={(e) => setArea(e.target.value)}><option value="">All islands</option>{areas.map((a) => <option key={a}>{a}</option>)}</select>
          <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All types</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
          <label className="arch-t"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived{archivedCount ? ` (${archivedCount})` : ""}</label>
          <div className="seg2">
            <button className={view === "board" ? "on" : ""} onClick={() => setView("board")}>Board</button>
            <button className={view === "list" ? "on" : ""} onClick={() => setView("list")}>List</button>
          </div>
        </div>
      </div>

      {view === "board" ? (
        <div className="board">
          {COLS.map((c) => (
            <section key={c.key} className={`col c-${c.key} ${over === c.key ? "over" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setOver(c.key); }}
              onDragLeave={() => setOver((o) => (o === c.key ? null : o))}
              onDrop={(e) => { e.preventDefault(); setOver(null); if (drag != null) move(drag, c.key); setDrag(null); }}>
              <header>
                <b>{c.title}</b><span className="n">{by(c.key).length}</span>
                {(c.key === "done" || c.key === "cancelled") && by(c.key).some((r) => !r.archivedAt)
                  ? <button className="clr" onClick={() => clearColumn(c.key)} title="Remove these from the board">Clear column</button>
                  : <span className="h">{c.hint}</span>}
              </header>
              <div className="cards2">
                {by(c.key).map((r) => (
                  <article key={r.id} className={`tk ${drag === r.id ? "drag" : ""} ${sel === r.id ? "sel" : ""} ${r.archivedAt ? "arch" : ""}`} draggable
                    onDragStart={(e) => { setDrag(r.id); e.dataTransfer.setData("text/plain", String(r.id)); }}
                    onDragEnd={() => { setDrag(null); setOver(null); }}
                    onClick={() => setSel(r.id)}>
                    <div className="tk-h">
                      <span className="code">{r.code}</span><span className={`chip k-${r.category.toLowerCase().replace(/\W+/g, "")}`}>{r.category}</span>
                      {r.archivedAt ? <span className="chip">Archived</span> : (r.status === "done" || r.status === "cancelled") && (
                        <button className="tk-x" title="Remove from board" aria-label={`Remove ${r.code} from board`}
                          onClick={(e) => { e.stopPropagation(); archive({ ids: [r.id], archived: true }, () => `${r.code} removed from the board`); }}>✕</button>
                      )}
                    </div>
                    <p>{r.text}</p>
                    <div className="tk-f">
                      <span>{r.area}</span>
                      <span className="sp" />
                      {r.messages > 0 && <span className="cm" title={`${r.messages} chat messages`}>💬 {r.messages}</span>}
                      <span title={when(r.createdAt)}>{ago(r.createdAt)}</span>
                      {r.hero ? <span className="ava" title={`${r.hero} from ${r.heroArea}`}>{r.hero.slice(0, 1).toUpperCase()}</span> : <span className="ava none" title="No Hero yet">?</span>}
                    </div>
                  </article>
                ))}
                {!by(c.key).length && <div className="empty2">Nothing here</div>}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="lst card">
          <table>
            <thead><tr><th>Code</th><th>Need</th><th>Island</th><th>Type</th><th>Status</th><th>Hero</th><th>Created</th><th>Chat</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} onClick={() => setSel(r.id)} className={sel === r.id ? "sel" : ""}>
                  <td className="code">{r.code}</td><td className="need">{r.text}</td><td>{r.area}</td><td>{r.category}</td>
                  <td><span className={`pill p-${r.status}`}>{LABEL[r.status]}</span></td>
                  <td>{r.hero ?? "—"}</td><td title={when(r.createdAt)}>{ago(r.createdAt)}</td><td>{r.messages || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <p className="muted" style={{ padding: 20 }}>No requests match.</p>}
        </div>
      )}

      {sel != null && (
        <>
          <div className="scrim" onClick={() => setSel(null)} />
          <aside className="drawer" aria-label="Request details">
            {!detail ? <p className="muted" style={{ padding: 24 }}>Loading…</p> : (
              <>
                <div className="dr-h">
                  <div><span className="code">{detail.request.code}</span> <span className="chip">{detail.request.category}</span></div>
                  <button className="x" onClick={() => setSel(null)} aria-label="Close">✕</button>
                </div>
                <p className="dr-need">{detail.request.text}</p>
                <div className="dr-st">
                  {COLS.map((c) => (
                    <button key={c.key} className={detail.request.status === c.key ? `on s-${c.key}` : ""} onClick={() => move(detail.request.id, c.key)}
                      disabled={c.key === "accepted" && !detail.request.heroId}>{c.title}</button>
                  ))}
                </div>
                <dl className="dr-f">
                  <dt>Requester</dt><dd><a href={`tel:${detail.request.phone}`}>{pretty(detail.request.phone)}</a> · {detail.request.area}</dd>
                  <dt>Hero</dt><dd>{detail.request.hero ? <>{detail.request.hero} from {detail.request.heroArea} · <a href={`tel:${detail.request.heroPhone}`}>{pretty(detail.request.heroPhone)}</a></> : "Not accepted yet"}</dd>
                  <dt>Alerted</dt><dd>{detail.request.alerted} Heroes · {detail.request.declined} said not possible</dd>
                  <dt>Posted</dt><dd>{when(detail.request.createdAt)}</dd>
                  <dt>Accepted</dt><dd>{when(detail.request.acceptedAt)}</dd>
                  <dt>Finished</dt><dd>{when(detail.request.doneAt)}</dd>
                </dl>
                <h3 className="dr-c">Chat <span className="muted small">· updates live</span></h3>
                <div className="dr-chat">
                  {!detail.messages.length && <p className="muted small">No messages yet.</p>}
                  {detail.messages.map((m) => m.sender === "system"
                    ? <div key={m.id} className="sys">{m.body} · {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                    : <div key={m.id} className={`msg ${m.sender === "requester" ? "me" : "them"}`}>
                        <span className="by">{m.sender === "requester" ? "Requester" : detail.request.hero}</span>
                        <div className="b">{m.body}</div>
                        <span className="at">{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>)}
                </div>
                {(detail.request.status === "done" || detail.request.status === "cancelled") && (
                  detail.request.archivedAt
                    ? <button className="btn ghost block" onClick={() => archive({ ids: [detail.request.id], archived: false }, () => `${detail.request.code} is back on the board`)}>Put back on the board</button>
                    : <button className="btn block" onClick={() => archive({ ids: [detail.request.id], archived: true }, () => `${detail.request.code} removed from the board`)}>Remove from board</button>
                )}
                <a className="btn ghost block" href={`/r/${detail.request.code}`} target="_blank" rel="noreferrer">Open public tracker</a>
              </>
            )}
          </aside>
        </>
      )}
      {toast && <div className="toast2" role="status">{toast}</div>}
    </main>
  );
}
