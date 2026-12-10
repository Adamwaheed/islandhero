"use client";
import { useCallback, useEffect, useState } from "react";
import { ago, api, statusLabel } from "@/lib/client";
import { outcomeText } from "@/lib/outcomes";
import type { PublicRequest } from "@/lib/queries";
import OtpInput from "./OtpInput";

const t = (ms: number | null) =>
  ms ? new Date(ms).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

/** Sign in with phone + OTP, then see every request you made and its live status. */
export default function MyRequests() {
  const [me, setMe] = useState<{ phone: string; pretty: string; admin?: boolean } | null | undefined>(undefined);
  const [adminName, setAdminName] = useState<string | null>(null); // an admin abroad, signed in with no phone
  const [list, setList] = useState<(PublicRequest & { chatToken?: string | null; teamChat?: boolean })[] | null>(null);
  const [phone, setPhone] = useState("");
  const [otpId, setOtpId] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [slow, setSlow] = useState(false); // the SMS gateway is taking its time
  const [otpReset, setOtpReset] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const loadSession = useCallback(async () => {
    const s = await api<{ phone: string | null; pretty: string | null; admin?: boolean; adminName?: string | null }>("/api/session").catch(() => ({ phone: null, pretty: null, admin: false, adminName: null }));
    setAdminName(s.adminName ?? null);
    setMe(s.phone ? { phone: s.phone, pretty: s.pretty!, admin: s.admin } : null);
  }, []);
  useEffect(() => { loadSession(); }, [loadSession]);

  useEffect(() => {
    if (!me) return;
    const load = () =>
      api<{ requests: (PublicRequest & { chatToken?: string | null; teamChat?: boolean })[] }>("/api/me/requests").then((d) => setList(d.requests)).catch(() => setMe(null));
    load();
    const id = setInterval(load, 8000);
    return () => clearInterval(id);
  }, [me]);

  const sendCode = async () => {
    setErr(""); setBusy(true);
    try {
      const r = await api<{ otpId: string; devCode?: string; slow?: boolean }>("/api/otp", { purpose: "login", phone });
      setOtpId(r.otpId); setDevCode(r.devCode); setSlow(!!r.slow);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const verify = async (code: string) => {
    setErr(""); setBusy(true);
    try {
      const s = await api<{ phone: string; pretty: string }>("/api/session", { otpId, code });
      setOtpId("");
      await loadSession();
      void s;
    } catch (e) { setErr((e as Error).message); setOtpReset((n) => n + 1); } finally { setBusy(false); }
  };
  const signOut = async () => {
    await fetch("/api/session", { method: "DELETE" }).catch(() => {});
    setMe(null); setAdminName(null); setList(null); setPhone("");
  };

  if (me === undefined) return <p className="muted">Loading…</p>;

  if (!me)
    return (
      <div className="card strong pane" style={{ maxWidth: 520 }}>
        {adminName && <p>Signed in as <b>{adminName}</b>. <a href="/admin">Open the admin area</a> or <button type="button" className="linkish" onClick={signOut}>sign out</button></p>}
        <h3 style={{ fontSize: 22 }}>Sign in with your phone</h3>
        <p className="muted small" style={{ margin: "6px 0 14px" }}>
          Use the number you asked for help with. We text you a 6-digit code — no password needed.
        </p>
        {!otpId ? (
          <>
            <label className="field"><span className="lbl">Phone number</span>
              <input inputMode="tel" autoComplete="tel" placeholder="7xx xxxx" value={phone}
                onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendCode()} />
            </label>
            <div className="err">{err}</div>
            <button className="btn block" disabled={busy} onClick={sendCode}>{busy ? "Sending…" : "Send code"}</button>
          </>
        ) : (
          <>
            <p className="small">Enter the code sent to {phone}.</p>
            {slow && <p className="devcode" role="status">SMS is slow right now, so your code may take a few minutes. Please stay on this page.</p>}
            {devCode && <p className="devcode">Development mode: the code is <b>{devCode}</b></p>}
            <OtpInput onComplete={verify} disabled={busy} resetKey={otpReset} />
            <div className="err">{err}</div>
            <div className="row">
              <button className="btn ghost" onClick={() => setOtpId("")}>Change number</button>
              <button className="btn ghost" disabled={busy} onClick={sendCode}>Resend code</button>
            </div>
          </>
        )}
      </div>
    );

  return (
    <div>
      <div className="sec-h">
        <div>
          <p className="muted" style={{ margin: 0 }}>Signed in as <b style={{ color: "var(--ink)" }}>{me.pretty}</b></p>
        </div>
        <div className="row">
          {me.admin && <a className="btn teal" href="/admin">Admin board</a>}
          <a className="btn" href="/">New request</a>
          <button className="btn ghost" onClick={signOut}>Sign out</button>
        </div>
      </div>
      {list === null ? <p className="muted">Loading your requests…</p> : !list.length ? (
        <p className="muted">You have not asked for help yet. When you do, it shows up here with its status.</p>
      ) : (
        <div className="cards">
          {list.map((r) => (
            <a key={r.code} className="rq" href={`/r/${r.code}`}>
              <div className="m"><span className="cat">{r.code} · {r.category}</span><span className={`pill p-${r.status}`}>{statusLabel[r.status]}</span></div>
              <div className="t">{r.text}</div>
              <ol className="mini">
                <li className="on">Posted {t(r.createdAt)} · {r.alerted} Heroes alerted</li>
                {(r.hero || r.status === "open") && <li className={r.hero ? "on" : ""}>{r.hero ? `${r.hero} accepted · ${t(r.acceptedAt)}` : "Waiting for a Hero"}</li>}
                {r.doneAt && <li className="on">{outcomeText(r)} · {t(r.doneAt)}</li>}
              </ol>
              <div className="m"><span>{r.area} · {ago(r.createdAt)}</span><span>Open →</span></div>
              {r.chatToken && (
                <span className="btn teal chatbtn" onClick={(e) => { e.preventDefault(); location.href = `/c/${r.chatToken}`; }}>
                  {r.status === "accepted" ? `Chat with ${r.hero?.split(" from ")[0] ?? "your Hero"}` : r.status === "open" && r.teamChat ? "Chat with IslandHero" : "See the chat"}
                </span>
              )}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
