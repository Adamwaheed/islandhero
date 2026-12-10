"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AdminRequest } from "@/lib/admin";
import type { HeroAlertInfo } from "@/lib/dispatch";
import { ago } from "@/lib/client";
import { en } from "@/lib/i18n/en";
import { outcomeText } from "@/lib/outcomes";
import { useAdmin } from "./AdminShell";
import AdminHeroes from "./AdminHeroes";
import { call, clock, pretty, STATUSES, when, type Status } from "./shared";

type Msg = { id: number; sender: "requester" | "hero" | "admin" | "system"; body: string; createdAt: number };
type Detail = { request: AdminRequest; messages: Msg[]; heroes: HeroAlertInfo[]; requesterOnline: boolean };

/** One request: status, both people, what happened, and the live chat. */
export default function AdminRequestView({ id }: { id: number }) {
  const { move, archive, remove, owner, say } = useAdmin();
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [chatErr, setChatErr] = useState("");
  const log = useRef<HTMLDivElement>(null);

  const load = useCallback(() => call<Detail>(`/api/admin/requests/${id}`).then((d) => { setDetail(d); setError(""); }).catch((e: Error) => setError(e.message)), [id]);
  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  const count = detail?.messages.length;
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [count]);

  const post = async (body: object, done: string) => {
    setBusy(true);
    setChatErr("");
    try {
      const d = await call<Detail & { note?: string }>(`/api/admin/requests/${id}/chat`, { method: "POST", body: JSON.stringify(body) });
      setDetail(d);
      if (d.note || done) say(d.note || done);
      return true;
    } catch (e) {
      setChatErr((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const back = <Link className="ad-link" href="/admin">← Back to the board</Link>;
  if (!detail) return <>{back}<p className="muted" role="status">{error || "Loading…"}</p></>;

  const { request: r, messages } = detail;
  const setStatus = async (s: Status) => { if (await move(r.id, s)) load(); };
  const started = r.adminChatAt != null;
  const send = async () => {
    if (!text.trim() || busy) return;
    if (await post({ body: text }, started ? "" : `Chat started. ${pretty(r.phone)} was texted the link.`)) setText("");
  };
  const finished = r.status === "done" || r.status === "cancelled";
  const setArchived = async (archived: boolean) => {
    await archive({ ids: [r.id], archived }, () => `${r.code} ${archived ? "removed from the board" : "is back on the board"}`);
    load();
  };

  return (
    <>
      {back}
      {error && <p className="ad-err" role="alert">Can’t update right now: {error}</p>}
      <div className="ad-req">
        <div className="ad-l">
          <div>
            <p className="ad-meta"><b>{r.code}</b> {r.category} · {r.area} · posted {ago(r.createdAt)}</p>
            <h1>{r.text}</h1>
          </div>
          {r.status === "open" && r.storm === 1 && <p className="ad-err" role="status">Red warning: only Heroes who help by phone were alerted. The rest are alerted when you lower the warning.</p>}
          {r.removedAt && (
            <div className="ad-gone" role="status">
              <p><b>Removed from the website.</b> Only admins can see it.</p>
              <div>
                <button className="btn ghost" onClick={async () => { if (await remove(r, "restore")) load(); }}>Put back</button>
                {owner && <button className="btn" onClick={async () => { if (await remove(r, "delete")) router.push("/admin/requests"); }}>Delete for good</button>}
              </div>
            </div>
          )}
          <div className="ad-st" role="group" aria-label="Status">
            {STATUSES.map((s) => (
              <button key={s.key} className={`s-${s.key}`} aria-pressed={r.status === s.key} onClick={() => { if (r.status !== s.key) setStatus(s.key); }}
                disabled={!!r.removedAt || (s.key === "accepted" && !r.heroId)} title={s.key === "accepted" && !r.heroId ? "A Hero has to accept it first" : undefined}>{s.title}</button>
            ))}
          </div>
          {finished && !r.removedAt && (
            <section className="ad-box">
              <h2>What the public sees</h2>
              <div><strong>{outcomeText(r)}</strong>{r.outcomeNote && <span>{r.outcomeNote}</span>}</div>
              <button className="ad-link" onClick={() => setStatus(r.status as Status)}>{r.outcome ? "Change" : "Say how it was resolved"}</button>
            </section>
          )}
          <div className="ad-two">
            <section className="ad-box">
              <h2>Asked for help</h2>
              <div><strong>{pretty(r.phone)}</strong><span className="muted">{r.area}</span></div>
              {(r.urgency || r.needs || r.place) && (
                <div className="ad-more">
                  {r.urgency && <span>How soon: <b>{en.ask.urg[r.urgency] ?? r.urgency}</b></span>}
                  {r.needs && <span>With them: <b>{r.needs.split(",").map((n) => en.ask.with[n] ?? n).join(", ")}</b></span>}
                  {r.place && <span>House or landmark: <b>{r.place}</b></span>}
                </div>
              )}
              <a className="btn" href={`tel:${r.phone}`}>Call requester</a>
            </section>
            <section className="ad-box">
              <h2 className="he">Hero helping</h2>
              {r.hero ? (
                <>
                  <div><strong>{r.hero}</strong><span className="muted">{pretty(r.heroPhone)} · {r.heroArea}</span></div>
                  <a className="btn teal" href={`tel:${r.heroPhone}`}>Call Hero</a>
                  <Link className="ad-link" href={`/admin/heroes/${r.heroId}`}>Message on Telegram</Link>
                </>
              ) : <p className="muted">No one has accepted yet.</p>}
            </section>
          </div>
          {r.status === "open" && <AdminHeroes request={r} heroes={detail.heroes} onChange={setDetail} />}
          <section className="ad-box">
            <h2 className="big">What happened</h2>
            <ol className="ad-log">
              <li><time>{when(r.createdAt)}</time><span>Posted, and {r.alerted} Hero{r.alerted === 1 ? "" : "es"} alerted{r.declined > 0 && `. ${r.declined} said not possible`}</span></li>
              {r.acceptedAt && <li><time>{when(r.acceptedAt)}</time><b>{r.hero ? `${r.hero} from ${r.heroArea} accepted` : "Accepted"}</b></li>}
              {r.doneAt && <li><time>{when(r.doneAt)}</time><span>{r.status === "cancelled" ? "Closed" : "Done"}</span></li>}
            </ol>
            <div className="ad-acts">
              {!r.removedAt && <a className="ad-link" href={`/r/${r.code}`} target="_blank" rel="noreferrer">Open public tracker</a>}
              {!r.removedAt && <button className="ad-link red" style={{ minHeight: 0 }} onClick={async () => { if (await remove(r, "remove")) load(); }}>Remove from the website</button>}
              {finished && !r.removedAt && <button className="ad-link" onClick={() => setArchived(!r.archivedAt)}>{r.archivedAt ? "Put back on the board" : "Remove from board"}</button>}
            </div>
          </section>
        </div>
        <section className="ad-chat" aria-label="Chat">
          <header><h2>Chat</h2>{detail.requesterOnline ? <span className="ad-on">Requester is here now</span> : <span className="muted">{started ? "You, the requester" : r.hero ? "The requester" : ""}{(started || r.hero) && r.hero ? ` and ${r.hero}` : ""}</span>}</header>
          <div className="b" ref={log}>
            {!messages.length && <p className="s">{finished ? "No messages." : "No messages yet. Write the first one below, and we’ll text them a link to join."}</p>}
            {messages.map((m) => m.sender === "system"
              ? <p key={m.id} className="s">{m.body} · {clock(m.createdAt)}</p>
              : <div key={m.id} className={`m ${m.sender}`}>
                  <small>{m.sender === "requester" ? "Requester" : m.sender === "admin" ? "IslandHero team" : r.hero ?? "Hero"} · {clock(m.createdAt)}</small>
                  <p>{m.body}</p>
                </div>)}
          </div>
          {finished ? <p className="end">This request is finished, so the chat is closed.</p> : (
            <form className="ad-say" onSubmit={(e) => { e.preventDefault(); send(); }}>
              {chatErr && <p className="ad-err" role="alert">{chatErr}</p>}
              <textarea rows={2} maxLength={1000} aria-label="Message" placeholder={started ? "Write a message" : "Say how you can help"} value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (started && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
              <button className="btn" disabled={busy || !text.trim()}>{busy ? "Sending…" : started ? "Send" : "Start chat and send SMS"}</button>
              <div className="nt">
                <span className="muted">{!started ? `We text ${pretty(r.phone)} a link to join.` : r.chatSmsAt ? `Link texted ${ago(r.chatSmsAt)}.` : ""}{r.hero ? ` ${r.hero} sees your messages too.` : ""}</span>
                {started && <button type="button" className="ad-link" disabled={busy} onClick={() => post({ resend: true }, "Link texted again")}>Text the link again</button>}
              </div>
            </form>
          )}
        </section>
      </div>
    </>
  );
}
