"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { AreaOption } from "@/lib/areas-data";
import IslandPicker from "./IslandPicker";
import OtpInput from "./OtpInput";
import RequestStatus from "./RequestStatus";

/* Minimal typing for the browser's Web Speech API (Chrome, Edge, Safari). */
type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
type SpeechEvent = { resultIndex: number; results: ArrayLike<SpeechResult> };
type Recognizer = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void;
  onresult: ((e: SpeechEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

export default function AskForm({ areas }: { areas: AreaOption[] }) {
  const [step, setStep] = useState<"form" | "otp" | "live">("form");
  const [text, setText] = useState("");
  const [area, setArea] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [otpId, setOtpId] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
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

  // ---- voice
  const [canSpeak, setCanSpeak] = useState(false);
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [vnote, setVnote] = useState("");
  const rec = useRef<Recognizer | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) setText((t) => (t.trim() ? t.replace(/\s*$/, " ") : "") + res[0].transcript.trim());
        else live += res[0].transcript;
      }
      setPartial(live);
    };
    r.onend = () => {
      setListening(false);
      setPartial("");
      setVnote((n) => (n.startsWith("Speak") ? "Check the text, then press Send my request." : n));
    };
    r.onerror = (e) => {
      setListening(false);
      setVnote(e.error === "not-allowed" ? "Microphone is blocked. Allow it in your browser, or type your need." : "Voice stopped. Tap to try again, or type.");
    };
    rec.current = r;
    setCanSpeak(true);
    return () => r.stop();
  }, []);

  const toggleMic = () => {
    if (!rec.current) return;
    if (listening) return rec.current.stop();
    try {
      rec.current.start();
      setListening(true);
      setVnote("Speak now. Your words appear in the box; you can fix them before sending.");
    } catch {
      setVnote("Voice could not start. Please type your need.");
    }
  };

  const send = async () => {
    setErr("");
    if (text.trim().length < 8) return setErr("Please describe what you need in a few more words.");
    if (!area) return setErr("Please choose your island or area from the list.");
    if (listening) rec.current?.stop();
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
      const r = await api<{ otpId: string; devCode?: string }>("/api/otp", { purpose: "request", text, area, phone });
      setOtpId(r.otpId);
      setDevCode(r.devCode);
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
            placeholder={canSpeak ? "Type here, or tap the red button and speak." : "Type what you need here."} />
          {canSpeak && (
            <button type="button" className={`mic${listening ? " on" : ""}`} aria-pressed={listening} onClick={toggleMic}>
              <span className="disc">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                </svg>
              </span>
              <span>{listening ? "Listening… tap to stop" : "Tap and speak"}</span>
            </button>
          )}
        </div>
        {partial && <div className="partial">{partial}</div>}
        {vnote && <div className="vnote">{vnote}</div>}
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
