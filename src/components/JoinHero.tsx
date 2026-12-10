"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { HERO_DISCLAIMER } from "@/lib/terms";
import type { AreaOption } from "@/lib/areas-data";
import IslandPicker from "./IslandPicker";
import OtpInput from "./OtpInput";
import ShareButtons from "./ShareButtons";

type Joined = { token: string; link: string; qrSvg: string; simulated: boolean; nickname: string; area: string };

export default function JoinHero({ areas }: { areas: AreaOption[] }) {
  const [step, setStep] = useState(1);
  const [area, setArea] = useState("");
  const [nickname, setNickname] = useState("");
  const [agree, setAgree] = useState(false); // the disclaimer, required to join
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [otpId, setOtpId] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [slow, setSlow] = useState(false); // the SMS gateway is taking its time
  const [otpReset, setOtpReset] = useState(0);
  const [joined, setJoined] = useState<Joined | null>(null);

  // after the QR step, wait for the Hero to press Start in Telegram
  useEffect(() => {
    if (step !== 3 || !joined) return;
    const id = setInterval(async () => {
      try {
        const s = await api<{ heroId: number; linked: boolean }>(`/api/heroes/status?token=${joined.token}`);
        if (s.linked) { setStep(4); window.dispatchEvent(new CustomEvent("ehee:joined", { detail: s.heroId })); }
      } catch { /* keep waiting */ }
    }, 3000);
    return () => clearInterval(id);
  }, [step, joined]);

  const sendCode = async () => {
    setErr("");
    if (!area) return setErr("Please choose your island or area from the list.");
    if (nickname.trim().length < 2) return setErr("Please enter a nickname (2 letters or more).");
    if (!agree) return setErr("Please read and tick the box to agree before joining.");
    setBusy(true);
    try {
      const r = await api<{ otpId: string; devCode?: string; slow?: boolean }>("/api/otp", { purpose: "hero", area, nickname, phone, agree });
      setOtpId(r.otpId); setDevCode(r.devCode); setSlow(!!r.slow); setStep(2);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const verify = async (code: string) => {
    setErr(""); setBusy(true);
    try {
      setJoined(await api<Joined>("/api/heroes/join", { otpId, code }));
      setStep(3);
    } catch (e) { setErr((e as Error).message); setOtpReset((n) => n + 1); } finally { setBusy(false); }
  };

  const bars = (
    <div className="steps">{[1, 2, 3].map((i) => <span key={i} className={i <= step ? "on" : ""} />)}</div>
  );

  return (
    <div className="card jc">
      {bars}
      {step === 1 && (
        <>
          <h3 style={{ fontSize: 22, marginBottom: 14 }}>Become a Hero</h3>
          <div className="field"><label className="lbl" htmlFor="join-area">Your location</label>
            <IslandPicker id="join-area" variant="boxed" options={areas} value={area} onChange={setArea} />
          </div>
          <label className="field"><span className="lbl">Nickname or any name</span>
            <input maxLength={24} placeholder="e.g. Boat Ali, Night owl" value={nickname} onChange={(e) => setNickname(e.target.value)} />
          </label>
          <label className="field"><span className="lbl">Phone number (for the code)</span>
            <input inputMode="tel" autoComplete="tel" placeholder="7xx xxxx" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <div className="err">{err}</div>
          <label className="agree">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>
              {HERO_DISCLAIMER.replace("Terms of Use and Privacy Policy.", "")}
              <a href="/terms" target="_blank" rel="noopener">Terms of Use</a> and <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a>.
            </span>
          </label>
          <button className="btn teal block" disabled={busy || !agree} onClick={sendCode}>{busy ? "Sending…" : "Send code"}</button>
          <p className="small muted" style={{ margin: "10px 0 0" }}>
            Only your nickname and location are shown to others. Your number is shared with a person only if you accept their request.
          </p>
        </>
      )}
      {step === 2 && (
        <>
          <h3 style={{ fontSize: 22 }}>Verify your phone</h3>
          <p className="muted small" style={{ margin: "6px 0 0" }}>Enter the 6-digit code sent to {phone}.</p>
          {slow && <p className="devcode" role="status">SMS is slow right now, so your code may take a few minutes. Please stay on this page.</p>}
            {devCode && <p className="devcode">Development mode: the code is <b>{devCode}</b></p>}
          <OtpInput onComplete={verify} disabled={busy} resetKey={otpReset} />
          <div className="err">{err}</div>
          <div className="row">
            <button className="btn ghost" onClick={() => setStep(1)}>Change details</button>
            <button className="btn ghost" disabled={busy} onClick={sendCode}>Resend code</button>
          </div>
        </>
      )}
      {step === 3 && joined && (
        <>
          <h3 style={{ fontSize: 22 }}>Last step: subscribe on Telegram</h3>
          <p className="muted small" style={{ margin: "6px 0 0" }}>
            Scan with your phone camera, then tap <b>Start</b> in Telegram. This page moves on by itself once you do.
          </p>
          <div className="qr">
            <div className="code" dangerouslySetInnerHTML={{ __html: joined.qrSvg }} />
            <div style={{ flex: 1, minWidth: 180 }}>
              <a className="btn ghost" href={joined.link} target="_blank" rel="noreferrer">Open in Telegram</a>
              <p className="small muted" style={{ overflowWrap: "anywhere" }}>{joined.link}</p>
              {joined.simulated && (
                <p className="small">No bot token is set, so use the <a href={`/dev/telegram?start=${joined.token}`} target="_blank" rel="noreferrer">Telegram simulator</a> to press Start.</p>
              )}
            </div>
          </div>
          <p className="small muted">Waiting for Telegram…</p>
        </>
      )}
      {step === 4 && joined && (
        <>
          <h3 style={{ fontSize: 22 }}>Welcome, {joined.nickname}.</h3>
          <p className="muted">You are now a Hero for {joined.area}. You will get requests on Telegram. You are the dot with the white ring in the {joined.area} cluster.</p>
          <ShareButtons compact />
          <div className="row">
            <a className="btn ghost" href="/hero">See the network</a>
            <button className="btn ghost" onClick={() => { setStep(1); setJoined(null); setNickname(""); setPhone(""); }}>Add another Hero</button>
          </div>
        </>
      )}
    </div>
  );
}
