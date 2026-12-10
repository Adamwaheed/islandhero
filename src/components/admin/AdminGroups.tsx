"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { GroupInfo, GroupPost } from "@/lib/groups";
import { call, clock, when } from "./shared";

type Detail = { groups: GroupInfo[]; audience: string; share: boolean; posts: GroupPost[] };

const stamp = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? clock(t) : when(t));
const people = (n: number) => `${n} Hero${n === 1 ? "" : "es"}`;
const name = (a: string) => a || "All Heroes";

/** How an admin's message is getting on. */
function delivery(p: GroupPost) {
  const left = p.total - p.sent - p.failed;
  if (left) return `Sending, ${p.sent} of ${p.total}`;
  return p.failed ? `Reached ${p.sent} of ${people(p.total)}` : `Sent to ${people(p.sent)}`;
}

/** Write to all Heroes or one island; they read and answer in Telegram. */
export default function AdminGroups({ start }: { start: string }) {
  const [at, setAt] = useState(start);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({}); // one per group, so a message can't slip into the wrong one
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const now = useRef(at);
  now.current = at;

  // answers for a group we have since left are dropped
  const show = (d: Detail) => { if (d.audience === now.current) setDetail(d); };
  useEffect(() => {
    const load = () => call<Detail>(`/api/admin/groups?audience=${encodeURIComponent(at)}`).then((d) => { show(d); }).catch((e: Error) => {
      if (at && e.message === "That group doesn’t exist.") setAt(""); // a link to an island with no Heroes
      else setErr(e.message);
    });
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [at]);

  const d = detail?.audience === at ? detail : null;
  const last = d?.posts.at(-1)?.id;
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [last, at]);
  const group = detail?.groups.find((g) => g.audience === at);
  const unread = d ? group?.unread ?? 0 : 0;

  const post = async (body: object) => {
    const d = await call<Detail>("/api/admin/groups", { method: "POST", body: JSON.stringify({ audience: at, ...body }) });
    show(d);
  };
  useEffect(() => {
    if (unread && last && document.visibilityState === "visible") post({ read: last }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread, last, at, detail]);

  const text = drafts[at] ?? "";
  const run = async (body: object, after?: () => void) => {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      await post(body);
      after?.();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="ad-top"><div>
        <h1>Group chat</h1>
        <p>Message every Hero at once, or just one island. It reaches them in Telegram.</p>
      </div></div>
      <div className="ad-grp">
        <div className="ad-gl" role="group" aria-label="Groups">
          {detail?.groups.map((g) => (
            <button key={g.audience} aria-pressed={g.audience === at} onClick={() => { setAt(g.audience); setErr(""); }}>
              <span>{name(g.audience)}<small>{people(g.members)}</small></span>
              {g.unread > 0 && <i className="ad-n" aria-label={`${g.unread} new`}>{g.unread}</i>}
            </button>
          ))}
        </div>
        <section className="ad-chat" aria-label={`Chat with ${name(at)}`}>
          <header>
            <h2>{name(at)}</h2>
            {d && <label className="ad-check"><input type="checkbox" checked={d.share} disabled={busy} onChange={(e) => run({ share: e.target.checked })} /> Heroes see each other’s replies</label>}
          </header>
          <div className="b" ref={log}>
            {!d ? <p className="s">{err || "Loading…"}</p> : !d.posts.length && <p className="s">No messages yet.</p>}
            {d?.posts.map((p) => (
              <div key={p.id} className={`m wide ${p.sender === "admin" ? "admin" : "requester"}`}>
                <small>{p.sender === "admin" ? "IslandHero team" : <Link href={`/admin/heroes/${p.heroId}`}>{p.name}</Link>} · {stamp(p.createdAt)}</small>
                <p>{p.body}</p>
                {p.sender === "admin" && <small className={p.failed ? "bad" : ""}>{delivery(p)}</small>}
              </div>
            ))}
          </div>
          {group && (group.members === 0 ? <p className="end">No Hero here is on Telegram yet.</p> : (
            <form className="ad-say" onSubmit={(e) => { e.preventDefault(); if (text.trim()) run({ body: text }, () => setDrafts((x) => ({ ...x, [at]: "" }))); }}>
              {err && <p className="ad-err" role="alert">{err}</p>}
              <textarea rows={2} maxLength={1000} aria-label={`Message to ${name(at)}`} placeholder={`Message ${at ? `Heroes in ${at}` : "all Heroes"}`} value={text}
                onChange={(e) => { const v = e.target.value; setDrafts((x) => ({ ...x, [at]: v })); }} />
              <button className="btn" disabled={busy || !text.trim()}>{busy ? "Sending…" : `Send to ${people(group.members)}`}</button>
            </form>
          ))}
        </section>
      </div>
    </>
  );
}
