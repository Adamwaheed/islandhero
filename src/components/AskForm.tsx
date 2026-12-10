"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { AreaOption } from "@/lib/areas-data";
import IslandPicker from "./IslandPicker";
import OtpInput from "./OtpInput";
import RequestStatus from "./RequestStatus";

/** One tap to start the sentence, for people who can't type much right now. */
const STARTS: Record<string, string> = {
  Medical: "I need medical help: ",
  "A ride": "I need a ride to ",
  "Food or water": "I need food or water: ",
  "Flood or fire": "There is a flood or fire: ",
  "Elderly care": "An older person needs help: ",
};

export default function AskForm({ areas }: { areas: AreaOption[] }) {
  const [step, setStep] = useState<"form" | "otp" | "live">("form");
  const [text, setText] = useState("");
  const [area, setArea] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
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

  const started = Object.keys(STARTS).find((k) => text.startsWith(STARTS[k]));
  const start = (k: string) => {
    const rest = started ? text.slice(STARTS[started].length) : text;
    setText(started === k ? rest : (STARTS[k] + rest).slice(0, 600)); // tapping it again takes it out
    box.current?.focus();
  };

  return (
    <form className="af" onSubmit={(e) => { e.preventDefault(); if (!busy) send(); }}>
      <h1><label htmlFor="need">What do you need?</label></h1>
      <textarea id="need" ref={box} rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder="A ride to the hospital, medicine, water…" />
      <div className="af-ch" role="group" aria-label="Common needs">
        {Object.keys(STARTS).map((k) => <button key={k} type="button" aria-pressed={started === k} onClick={() => start(k)}>{k}</button>)}
      </div>
      <div className="af-f">
        <label htmlFor="area">Where are you?</label>
        <IslandPicker id="area" variant="boxed" options={areas} value={area} onChange={setArea} placeholder="Type your island" />
      </div>
      {me ? (
        <p className="af-me">Your number: <b>{me.pretty}</b> <button type="button" className="linkish" onClick={signOut}>Not you?</button></p>
      ) : (
        <div className="af-f">
          <label htmlFor="ph">Your phone number</label>
          <input id="ph" type="tel" inputMode="tel" autoComplete="tel" placeholder="7xx xxxx" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
      )}
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" disabled={busy}>{busy ? (me ? "Sending…" : "Sending code…") : "Get help"}</button>
      <p className="af-n">{me ? "Heroes on your island are alerted straight away." : "We text you a code, then alert Heroes on your island."}</p>
      <p className="af-n af-terms">
        IslandHero only connects you with volunteer neighbours. By sending, you agree to the <a href="/terms">Terms of Use</a> and <a href="/privacy">Privacy Policy</a>.
      </p>
    </form>
  );
}
