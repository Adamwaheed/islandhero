"use client";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { SmsAudience, SmsBlast } from "@/lib/sms-all";
import { SMS_MAX_PARTS, SMS_PREFIX, smsParts } from "@/lib/sms-parts";
import { call, when } from "./shared";

type Overview = { count: number; areas: string[]; blasts: SmsBlast[] };
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
const WHO: Record<SmsAudience, string> = { now: "Seeking help now", ever: "Everyone who ever asked" };

function progress(b: SmsBlast) {
  const left = b.total - b.sent - b.failed - b.unsure;
  if (left) return `Sending, ${b.sent} of ${b.total}`;
  return [`${b.sent} of ${b.total} sent`, b.failed && `${b.failed} failed`, b.unsure && `${b.unsure} not confirmed`].filter(Boolean).join(", ");
}

/** Super admins only: one SMS to everyone who asked for help. */
export default function AdminSms() {
  const [audience, setAudience] = useState<SmsAudience>("now");
  const [area, setArea] = useState("");
  const [body, setBody] = useState("");
  const [data, setData] = useState<(Overview & { key: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const key = `${audience}|${area}`;
  const now = useRef(key);
  now.current = key;

  useEffect(() => {
    const load = () => call<Overview>(`/api/admin/sms?audience=${audience}&area=${encodeURIComponent(area)}`).then((d) => { if (now.current === key) setData({ ...d, key }); }).catch((e: Error) => setErr(e.message));
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [audience, area, key]);

  const count = data?.key === key ? data.count : null; // never show one group's number for another
  const parts = smsParts(SMS_PREFIX + body.trim());
  const long = parts > SMS_MAX_PARTS;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !count || !body.trim() || long) return;
    if (!confirm(`Send this SMS to ${people(count)}? It can’t be undone.\n\n${SMS_PREFIX}${body.trim()}`)) return;
    setBusy(true);
    setErr("");
    try {
      const d = await call<Overview>("/api/admin/sms", { method: "POST", body: JSON.stringify({ audience, area, body, expect: count }) });
      setData({ ...d, key });
      setBody("");
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="ad-top"><div>
        <h1>SMS</h1>
        <p>Text everyone seeking help at once. They can’t reply to it.</p>
      </div></div>
      <div className="ad-sms">
        <form className="ad-box ad-form" onSubmit={send}>
          <label>Who
            <select value={audience} onChange={(e) => setAudience(e.target.value as SmsAudience)}>
              <option value="now">Seeking help now (waiting or being helped)</option>
              <option value="ever">Everyone who has ever asked for help</option>
            </select>
          </label>
          <label>Where
            <select value={area} onChange={(e) => setArea(e.target.value)}><option value="">All islands</option>{data?.areas.map((a) => <option key={a}>{a}</option>)}</select>
          </label>
          <label>Message
            <textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} required />
          </label>
          <p className="muted">Starts with “{SMS_PREFIX.trim()}”. {long ? <b className="ad-err">Too long, please shorten it.</b> : count && body.trim() ? `${parts} SMS each, ${parts * count} in all.` : ""}</p>
          {err && <p className="ad-err" role="alert">{err}</p>}
          <button className="btn" disabled={busy || !count || !body.trim() || long}>{busy ? "Sending…" : count == null ? "Counting…" : count ? `Send to ${people(count)}` : "No one to text"}</button>
        </form>
        <div className="ad-table" role="region" aria-label="Sent before" tabIndex={0}>
          <table style={{ minWidth: 480 }}>
            <thead><tr><th scope="col">Message</th><th scope="col">To</th><th scope="col">Result</th></tr></thead>
            <tbody>
              {data?.blasts.map((b) => (
                <tr key={b.id}><td>{b.body}</td><td>{WHO[b.audience]}{b.area && <small>{b.area}</small>}</td><td>{progress(b)}<small>{when(b.createdAt)}</small></td></tr>
              ))}
            </tbody>
          </table>
          {data && !data.blasts.length && <p className="ad-none">Nothing sent yet.</p>}
        </div>
      </div>
    </>
  );
}
