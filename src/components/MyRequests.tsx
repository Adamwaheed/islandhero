"use client";
import { useCallback, useEffect, useState } from "react";
import { ago, api } from "@/lib/client";
import type { PublicRequest } from "@/lib/queries";
import { useT } from "./Lang";
import OtpInput from "./OtpInput";

// Maldives time, the same on the server and the phone
const MV = new Intl.DateTimeFormat("en-GB", { timeZone: "Indian/Maldives", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const t = (ms: number | null) => (ms ? MV.format(ms) : "");

/** Sign in with phone + OTP, then see every request you made and its live status. */
export default function MyRequests() {
  const T = useT();
  const [me, setMe] = useState<{ phone: string; pretty: string } | null | undefined>(undefined);
  const [list, setList] = useState<PublicRequest[] | null>(null);
  const [phone, setPhone] = useState("");
  const [otpId, setOtpId] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [otpReset, setOtpReset] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const loadSession = useCallback(async () => {
    const s = await api<{ phone: string | null; pretty: string | null }>("/api/session").catch(() => ({ phone: null, pretty: null }));
    setMe(s.phone ? { phone: s.phone, pretty: s.pretty! } : null);
  }, []);
  useEffect(() => { loadSession(); }, [loadSession]);

  useEffect(() => {
    if (!me) return;
    const load = () =>
      api<{ requests: PublicRequest[] }>("/api/me/requests").then((d) => setList(d.requests)).catch(() => setMe(null));
    load();
    const id = setInterval(load, 8000);
    return () => clearInterval(id);
  }, [me]);

  const sendCode = async () => {
    setErr(""); setBusy(true);
    try {
      const r = await api<{ otpId: string; devCode?: string }>("/api/otp", { purpose: "login", phone });
      setOtpId(r.otpId); setDevCode(r.devCode);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const verify = async (code: string) => {
    setErr(""); setBusy(true);
    try {
      const s = await api<{ phone: string; pretty: string }>("/api/session", { otpId, code });
      setMe(s); setOtpId("");
    } catch (e) { setErr((e as Error).message); setOtpReset((n) => n + 1); } finally { setBusy(false); }
  };
  const signOut = async () => {
    await fetch("/api/session", { method: "DELETE" }).catch(() => {});
    setMe(null); setList(null); setPhone("");
  };

  if (me === undefined) return <p className="muted">{T.common.loading}</p>;

  if (!me)
    return (
      <div className="card strong pane" style={{ maxWidth: 520 }}>
        <h3 style={{ fontSize: 22 }}>{T.mine.signIn}</h3>
        <p className="muted small" style={{ margin: "6px 0 14px" }}>
          {T.mine.signInP}
        </p>
        {!otpId ? (
          <>
            <label className="field"><span className="lbl">{T.common.phone}</span>
              <input inputMode="tel" autoComplete="tel" placeholder={T.common.phonePh} dir="ltr" value={phone}
                onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendCode()} />
            </label>
            <div className="err">{err}</div>
            <button className="btn block" disabled={busy} onClick={sendCode}>{busy ? T.common.sending : T.common.sendCode}</button>
          </>
        ) : (
          <>
            <p className="small">{T.mine.codeSent(phone)}</p>
            {devCode && <p className="devcode">{T.common.devCode} <b>{devCode}</b></p>}
            <OtpInput onComplete={verify} disabled={busy} resetKey={otpReset} />
            <div className="err">{err}</div>
            <div className="row">
              <button className="btn ghost" onClick={() => setOtpId("")}>{T.mine.change}</button>
              <button className="btn ghost" disabled={busy} onClick={sendCode}>{T.common.resend}</button>
            </div>
          </>
        )}
      </div>
    );

  return (
    <div>
      <div className="sec-h">
        <div>
          <p className="muted" style={{ margin: 0 }}>{T.mine.signedAs} <b style={{ color: "var(--ink)" }}><bdi>{me.pretty}</bdi></b></p>
        </div>
        <div className="row">
          <a className="btn" href="/#ask">{T.mine.newReq}</a>
          <button className="btn ghost" onClick={signOut}>{T.mine.signOut}</button>
        </div>
      </div>
      {list === null ? <p className="muted">{T.mine.loadingList}</p> : !list.length ? (
        <p className="muted">{T.mine.empty}</p>
      ) : (
        <div className="cards">
          {list.map((r) => (
            <a key={r.code} className="rq" href={`/r/${r.code}`}>
              <div className="m"><span className="cat"><bdi>{r.code}</bdi> · {T.cats[r.category] ?? r.category}</span><span className={`pill p-${r.status}`}>{T.status[r.status]}</span></div>
              <div className="t" dir="auto">{r.text}</div>
              <ol className="mini">
                <li className="on">{T.mine.posted(t(r.createdAt), r.alerted)}</li>
                <li className={r.hero ? "on" : ""}>{r.hero ? T.mine.accepted(r.hero, t(r.acceptedAt)) : T.mine.waiting}</li>
                {r.doneAt && <li className="on">{T.mine.completed(t(r.doneAt))}</li>}
              </ol>
              <div className="m"><span><bdi>{r.area}</bdi> · {ago(r.createdAt, T)}</span><span>{T.mine.open}</span></div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
