"use client";
import { useEffect, useState } from "react";
import { useAdmin } from "./AdminShell";
import { call } from "./shared";

type State = { telegram: { tgName: string; alerts: boolean } | null; link?: string; qrSvg?: string };

/** My own Telegram: connect it, and choose whether new requests reach me there. */
export default function AdminTelegram() {
  const { say } = useAdmin();
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const waiting = !!s?.link && !s.telegram;

  useEffect(() => { call<State>("/api/admin/telegram").then(setS).catch((e: Error) => setErr(e.message)); }, []);
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => call<State>("/api/admin/telegram").then((d) => { if (d.telegram) { setS(d); say("Telegram is connected"); } }).catch(() => {}), 3000);
    return () => clearInterval(t);
  }, [waiting, say]);

  const post = async (body: object, done?: string) => {
    setBusy(true);
    setErr("");
    try {
      const d = await call<State>("/api/admin/telegram", { method: "POST", body: JSON.stringify(body) });
      // while connecting a new account, keep waiting for it rather than showing the old one
      setS(d.link ? { ...d, telegram: null } : d);
      if (done) say(done);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="ad-top"><div>
        <h1>Telegram alerts</h1>
        <p>Get a message for every new request, and sign in without an SMS code.</p>
      </div></div>
      <section className="ad-box ad-tg">
        {err && <p className="ad-err" role="alert">{err}</p>}
        {!s ? !err && <p className="muted">Loading…</p> : s.telegram ? (
          <>
            <div><strong>Connected{s.telegram.tgName ? ` as ${s.telegram.tgName}` : ""}</strong></div>
            <label className="ad-check" style={{ padding: 0 }}><input type="checkbox" checked={s.telegram.alerts} disabled={busy} onChange={(e) => post({ alerts: e.target.checked }, e.target.checked ? "Alerts are on" : "Alerts are off")} /> Message me about every new request</label>
            <p className="muted">To sign in without SMS, send /login to the IslandHero bot.</p>
            <button className="ad-link" disabled={busy} onClick={() => post({ connect: true })}>Connect a different Telegram account</button>
          </>
        ) : s.link ? (
          <>
            <p>Open the link on the phone or computer that has your Telegram, then press <b>Start</b>. This page updates by itself.</p>
            <div className="ad-qr" dangerouslySetInnerHTML={{ __html: s.qrSvg ?? "" }} />
            <a className="btn teal" href={s.link} target="_blank" rel="noreferrer">Open Telegram</a>
            <p className="muted" role="status">Waiting for you to press Start…</p>
          </>
        ) : (
          <button className="btn" disabled={busy} onClick={() => post({ connect: true })}>Connect Telegram</button>
        )}
      </section>
    </>
  );
}
