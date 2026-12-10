"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { AreaOption } from "@/lib/areas-data";
import IslandPicker from "./IslandPicker";
import OtpInput from "./OtpInput";
import RequestStatus from "./RequestStatus";

export default function AskForm({ areas }: { areas: AreaOption[] }) {
  const [step, setStep] = useState<"form" | "otp" | "live">("form");
  const [text, setText] = useState("");
  const [area, setArea] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [otpId, setOtpId] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [slow, setSlow] = useState(false); // the SMS gateway is taking its time
  const [otpReset, setOtpReset] = useState(0);
  const [code, setCode] = useState("");
  // signed in = this device already verified a phone with an OTP
  const [me, setMe] = useState<{ phone: string; pretty: string } | null>(null);
  useEffect(() => {
    api<{ phone: string | null; pretty: string | null }>("/api/session")
      .then((s) => setMe(s.phone ? { phone: s.phone, pretty: s.pretty! } : null))
      .catch(() => {});
  }, []);
  const signOut = async () => {
    await fetch("/api/session", { method: "DELETE" }).catch(() => {});
    setMe(null);
  };

  const send = async () => {
    setErr("");
    if (text.trim().length < 8) return setErr("Please describe what you need in a few more words.");
    if (!area) return setErr("Please choose your island or area from the list.");
    setBusy(true);
    if (me) {
      // already verified on this device: post straight away
      try {
        const r = await api<{ code: string }>("/api/requests", { text, area });
        setCode(r.code);
        setStep("live");
      } catch (e) {
        const msg = (e as Error).message;
        if (/verify your phone/i.test(msg)) setMe(null); // session expired: fall back to the code step
        setErr(msg);
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      const r = await api<{ otpId: string; devCode?: string; slow?: boolean }>("/api/otp", { purpose: "request", text, area, phone });
      setOtpId(r.otpId);
      setDevCode(r.devCode); setSlow(!!r.slow);
      setStep("otp");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (otp: string) => {
    setErr("");
    setBusy(true);
    try {
      const r = await api<{ code: string }>("/api/requests", { otpId, code: otp });
      setCode(r.code);
      setStep("live");
      api<{ phone: string | null; pretty: string | null }>("/api/session")
        .then((s) => setMe(s.phone ? { phone: s.phone, pretty: s.pretty! } : null))
        .catch(() => {});
    } catch (e) {
      setErr((e as Error).message);
      setOtpReset((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  if (step === "live")
    return (
      <div className="card strong">
        <RequestStatus code={code} />
        <div className="pane" style={{ paddingTop: 0 }}>
          <div className="row">
            <a className="btn ghost" href="/me">See all my requests</a>
            <button className="btn ghost" onClick={() => { setText(""); setCode(""); setStep("form"); }}>New request</button>
          </div>
        </div>
      </div>
    );

  if (step === "otp")
    return (
      <div className="card strong">
        <div className="pane">
          <h3 style={{ fontSize: 22 }}>Enter the 6-digit code</h3>
          <p className="muted small" style={{ margin: "6px 0 0" }}>
            We sent it by SMS to {phone}. Your request goes out the moment the code matches.
          </p>
          {slow && <p className="devcode" role="status">SMS is slow right now, so your code may take a few minutes. Please stay on this page.</p>}
            {devCode && <p className="devcode">Development mode: the code is <b>{devCode}</b></p>}
          <OtpInput onComplete={verify} disabled={busy} resetKey={otpReset} />
          <div className="err">{err}</div>
          <div className="row">
            <button className="btn ghost" onClick={() => setStep("form")}>Edit request</button>
            <button className="btn ghost" disabled={busy} onClick={send}>Resend code</button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="card strong">
      <div className="seg">
        <label htmlFor="need">What do you need?</label>
        <div className="need">
          <textarea id="need" rows={4} maxLength={600} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Type what you need here." />
        </div>
      </div>
      <div className="row2">
        <div className="seg">
          <label htmlFor="area">Where are you?</label>
          <IslandPicker id="area" options={areas} value={area} onChange={setArea} />
        </div>
        {me ? (
          <div className="seg signed">
            <span className="lbl">Your phone number</span>
            <span>{me.pretty}</span>
            <span className="small muted"> · verified · <button type="button" className="linkish" onClick={signOut}>Not you?</button></span>
          </div>
        ) : (
        <div className="seg">
          <label htmlFor="ph">Your phone number</label>
          <input id="ph" inputMode="tel" autoComplete="tel" placeholder="7xx xxxx" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        )}
      </div>
      <div className="foot">
        <div className="err">{err}</div>
        <button className="btn" disabled={busy} onClick={send}>{busy ? (me ? "Sending…" : "Sending code…") : "Send my request"}</button>
      </div>
    </div>
  );
}
