"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { AreaOption } from "@/lib/areas-data";
import IslandPicker from "./IslandPicker";
import { useT } from "./Lang";
import OtpInput from "./OtpInput";

type Joined = { token: string; link: string; qrSvg: string; simulated: boolean; nickname: string; area: string };

export default function JoinHero({ areas }: { areas: AreaOption[] }) {
  const t = useT();
  const [step, setStep] = useState(1);
  const [area, setArea] = useState("");
  const [nickname, setNickname] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [otpId, setOtpId] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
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
    if (!area) return setErr(t.ask.errArea);
    if (nickname.trim().length < 2) return setErr(t.join.errNick);
    setBusy(true);
    try {
      const r = await api<{ otpId: string; devCode?: string }>("/api/otp", { purpose: "hero", area, nickname, phone });
      setOtpId(r.otpId); setDevCode(r.devCode); setStep(2);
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
          <h3 style={{ fontSize: 22, marginBottom: 14 }}>{t.join.h}</h3>
          <div className="field"><label className="lbl" htmlFor="join-area">{t.join.loc}</label>
            <IslandPicker id="join-area" variant="boxed" options={areas} value={area} onChange={setArea} />
          </div>
          <label className="field"><span className="lbl">{t.join.nick}</span>
            <input maxLength={24} placeholder={t.join.nickPh} dir="auto" value={nickname} onChange={(e) => setNickname(e.target.value)} />
          </label>
          <label className="field"><span className="lbl">{t.join.phone}</span>
            <input inputMode="tel" autoComplete="tel" placeholder={t.common.phonePh} dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <div className="err">{err}</div>
          <button className="btn teal block" disabled={busy} onClick={sendCode}>{busy ? t.common.sending : t.common.sendCode}</button>
          <p className="small muted" style={{ margin: "10px 0 0" }}>
            {t.join.privacy}
          </p>
        </>
      )}
      {step === 2 && (
        <>
          <h3 style={{ fontSize: 22 }}>{t.join.verifyH}</h3>
          <p className="muted small" style={{ margin: "6px 0 0" }}>{t.join.verifyP(phone)}</p>
          {devCode && <p className="devcode">{t.common.devCode} <b>{devCode}</b></p>}
          <OtpInput onComplete={verify} disabled={busy} resetKey={otpReset} />
          <div className="err">{err}</div>
          <div className="row">
            <button className="btn ghost" onClick={() => setStep(1)}>{t.join.change}</button>
            <button className="btn ghost" disabled={busy} onClick={sendCode}>{t.common.resend}</button>
          </div>
        </>
      )}
      {step === 3 && joined && (
        <>
          <h3 style={{ fontSize: 22 }}>{t.join.tgH}</h3>
          <p className="muted small" style={{ margin: "6px 0 0" }}>
            {t.join.tgP1} <b>{t.join.tgStart}</b> {t.join.tgP2}
          </p>
          <div className="qr">
            <div className="code" dangerouslySetInnerHTML={{ __html: joined.qrSvg }} />
            <div style={{ flex: 1, minWidth: 180 }}>
              <a className="btn ghost" href={joined.link} target="_blank" rel="noreferrer">{t.join.openTg}</a>
              <p className="small muted" style={{ overflowWrap: "anywhere" }} dir="ltr">{joined.link}</p>
              {joined.simulated && (
                <p className="small"><a href={`/dev/telegram?start=${joined.token}`} target="_blank" rel="noreferrer">{t.join.simulator}</a></p>
              )}
            </div>
          </div>
          <p className="small muted">{t.join.waitingTg}</p>
        </>
      )}
      {step === 4 && joined && (
        <>
          <h3 style={{ fontSize: 22 }}>{t.join.welcome(joined.nickname)}</h3>
          <p className="muted">{t.join.welcomeP(joined.area)}</p>
          <div className="row">
            <a className="btn ghost" href="#network">{t.join.seeNet}</a>
            <button className="btn ghost" onClick={() => { setStep(1); setJoined(null); setNickname(""); setPhone(""); }}>{t.join.another}</button>
          </div>
        </>
      )}
    </div>
  );
}
