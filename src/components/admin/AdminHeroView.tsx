"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AreaOption } from "@/lib/areas-data";
import type { AdminHero, TeamMessage } from "@/lib/hero-chat";
import AdminHeroManage from "./AdminHeroManage";
import { call, clock, pretty, when } from "./shared";

type Detail = { hero: AdminHero & { here: boolean }; messages: TeamMessage[] };

const stamp = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? clock(t) : when(t));

/** One Hero, and the team's chat with them: we write here, they read and answer in Telegram. */
export default function AdminHeroView({ id, areas }: { id: number; areas: AreaOption[] }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [chatErr, setChatErr] = useState("");
  const log = useRef<HTMLDivElement>(null);

  const load = useCallback(() => call<Detail>(`/api/admin/heroes/${id}`).then((d) => { setDetail(d); setError(""); }).catch((e: Error) => setError(e.message)), [id]);
  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  const messages = detail?.messages;
  const last = messages?.at(-1)?.id;
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [last]);
  // reading it here clears the "new" badge, but only if it is really on screen
  const unread = detail?.hero.unread ?? 0;
  useEffect(() => {
    if (unread && last && document.visibilityState === "visible") call<Detail>(`/api/admin/heroes/${id}`, { method: "POST", body: JSON.stringify({ read: last }) }).then(setDetail).catch(() => {});
  }, [id, unread, last, detail]);

  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setChatErr("");
    try {
      setDetail(await call<Detail>(`/api/admin/heroes/${id}`, { method: "POST", body: JSON.stringify({ body: text }) }));
      setText("");
    } catch (e) {
      setChatErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const back = <Link className="ad-link" href="/admin/heroes">← All Heroes</Link>;
  if (!detail || !messages) return <>{back}<p className="muted" role="status">{error || "Loading…"}</p></>;
  const h = detail.hero;

  return (
    <>
      {back}
      {error && <p className="ad-err" role="alert">Can’t update right now: {error}</p>}
      <div className="ad-req">
        <div className="ad-l">
          <h1>{h.nickname}</h1>
          {h.removed && (h.left
            ? <p className="ad-gone" style={{ margin: 0 }}><b>Left.</b> They took themselves out with /stop in the bot. They can join again on the website.</p>
            : <p className="ad-gone" style={{ margin: 0 }}><b>Removed.</b> They are no longer a Hero and can’t rejoin with this number.</p>)}
          <section className="ad-box">
            <dl className="ad-dl">
              <dt>Island</dt><dd>{h.area}</dd>
              <dt>Phone</dt><dd>{pretty(h.phone)}</dd>
              <dt>Telegram</dt><dd>{h.linked ? (h.paused ? "Connected, alerts paused" : "Connected") : "Not connected"}</dd>
              <dt>Website</dt><dd>{h.here ? <span className="ad-on">Here now</span> : "Not here now"}</dd>
              <dt>Helping</dt><dd>{h.helping ? <Link href={`/admin/requests/${h.helping.id}`}>{h.helping.code}</Link> : "No one right now"}</dd>
              <dt>Helped</dt><dd>{h.helped} {h.helped === 1 ? "time" : "times"}</dd>
              <dt>Joined</dt><dd>{when(h.createdAt)}</dd>
            </dl>
            <a className="btn teal" href={`tel:${h.phone}`}>Call {h.nickname}</a>
          </section>
          <AdminHeroManage key={`${h.id}:${h.nickname}:${h.area}`} hero={h} areas={areas} onChange={setDetail} />
        </div>
        <section className="ad-chat" aria-label={`Chat with ${h.nickname}`}>
          <header><h2>Chat</h2><span className="muted">On Telegram</span></header>
          <div className="b" ref={log}>
            {!messages.length && <p className="s">{h.linked ? `No messages yet. What you write goes to ${h.nickname}’s Telegram.` : "No messages."}</p>}
            {messages.map((m) => (
              <div key={m.id} className={`m ${m.sender === "admin" ? "admin" : "requester"}`}>
                <small>{m.sender === "admin" ? "IslandHero team" : h.nickname} · {stamp(m.createdAt)}</small>
                <p>{m.body}</p>
              </div>
            ))}
          </div>
          {!h.linked ? <p className="end">{h.removed ? `${h.nickname} was removed` : `${h.nickname} hasn’t connected Telegram`}, so you can’t message them here. Try calling.</p> : (
            <form className="ad-say" onSubmit={(e) => { e.preventDefault(); send(); }}>
              {chatErr && <p className="ad-err" role="alert">{chatErr}</p>}
              <textarea rows={2} maxLength={1000} aria-label={`Message to ${h.nickname}`} placeholder={`Message ${h.nickname}`} value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
              <button className="btn" disabled={busy || !text.trim()}>{busy ? "Sending…" : "Send to Telegram"}</button>
              {h.helping && <p className="muted" style={{ margin: 0 }}>{h.nickname} is helping on {h.helping.code}. They must use Reply in Telegram to answer you. Anything else they type goes to the person they’re helping.</p>}
            </form>
          )}
        </section>
      </div>
    </>
  );
}
