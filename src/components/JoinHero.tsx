"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { LANGS, ROLES } from "@/lib/heroes";
import { HERO_DISCLAIMER } from "@/lib/terms";
import type { AreaOption } from "@/lib/areas-data";
import IslandPicker from "./IslandPicker";
import { useT } from "./Lang";
import OtpInput from "./OtpInput";
import ShareButtons from "./ShareButtons";

type Joined = { token: string; link: string; qrSvg: string; simulated: boolean; nickname: string; area: string; byPhone?: boolean };

export default function JoinHero({ areas }: { areas: AreaOption[] }) {
  const t = useT();
  const [step, setStep] = useState(1);
  const [area, setArea] = useState("");
  const [nickname, setNickname] = useState("");
  const [phone, setPhone] = useState("");
  // how they can help (see lib/heroes.ts)
  const [inPerson, setInPerson] = useState(true);
  const [byPhone, setByPhone] = useState(false);
  const [role, setRole] = useState("");
  const [langs, setLangs] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [otpId, setOtpId] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [slow, setSlow] = useState(false); // the SMS gateway is taking its time
  const [agree, setAgree] = useState(false); // the disclaimer, required to join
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
    if (!inPerson && !byPhone) return setErr(t.join.errHow);
    if (!agree) return setErr("Please read and tick the box to agree before joining.");
    setBusy(true);
    try {
      const r = await api<{ otpId: string; devCode?: string; slow?: boolean }>("/api/otp", { purpose: "hero", area, nickname, phone, agree, inPerson, byPhone, role: role || undefined, langs });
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
          <h3 style={{ fontSize: 22, marginBottom: 14 }}>{t.join.h}</h3>
          <div className="field"><label className="lbl" htmlFor="join-area">{t.join.loc}</label>
            <IslandPicker id="join-area" variant="boxed" options={areas} value={area} onChange={setArea} />
          </div>
          <label className="field"><span className="lbl">{t.join.nick}</span>
            <input maxLength={24} placeholder={t.join.nickPh} dir={nickname ? "auto" : undefined} value={nickname} onChange={(e) => setNickname(e.target.value)} />
          </label>
          <fieldset className="field helpways">
            <legend className="lbl">{t.join.howH}</legend>
            <div className="chips">
              <label className="chip"><input type="checkbox" checked={inPerson} onChange={(e) => setInPerson(e.target.checked)} />🚶 {t.join.inPerson}</label>
              <label className="chip"><input type="checkbox" checked={byPhone} onChange={(e) => setByPhone(e.target.checked)} />📞 {t.join.byPhone}</label>
            </div>
            <p className="small muted" style={{ margin: "6px 0 0" }}>{t.join.howHint}</p>
          </fieldset>
          {byPhone && (
            <>
              <fieldset className="field helpways">
                <legend className="lbl">{t.join.roleH} <span className="opt">{t.ask.optional}</span></legend>
                <div className="chips">
                  {ROLES.map((r) => (
                    <button key={r} type="button" className="chip" aria-pressed={role === r} onClick={() => setRole(role === r ? "" : r)}>{t.roles[r]}</button>
                  ))}
                </div>
                <p className="small muted" style={{ margin: "6px 0 0" }}>{t.join.roleHint}</p>
              </fieldset>
              <fieldset className="field helpways">
                <legend className="lbl">{t.join.langH}</legend>
                <div className="chips">
                  {LANGS.map((l) => (
                    <label key={l} className="chip"><input type="checkbox" checked={langs.includes(l)}
                      onChange={(e) => setLangs(e.target.checked ? [...langs, l] : langs.filter((x) => x !== l))} />{t.join.langs[l]}</label>
                  ))}
                </div>
              </fieldset>
            </>
          )}
          <label className="field"><span className="lbl">{t.join.phone}</span>
            <input inputMode="tel" autoComplete="tel" placeholder={t.common.phonePh} dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <div className="err">{err}</div>
          <label className="agree">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span dir="ltr">
              {HERO_DISCLAIMER.replace("Terms of Use and Privacy Policy.", "")}
              <a href="/terms" target="_blank" rel="noopener">Terms of Use</a> and <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a>.
            </span>
          </label>
          <button className="btn teal block" disabled={busy || !agree} onClick={sendCode}>{busy ? t.common.sending : t.common.sendCode}</button>
          <p className="small muted" style={{ margin: "10px 0 0" }}>
            {t.join.privacy}
          </p>
        </>
      )}
      {step === 2 && (
        <>
          <h3 style={{ fontSize: 22 }}>{t.join.verifyH}</h3>
          <p className="muted small" style={{ margin: "6px 0 0" }}>{t.join.verifyP(phone)}</p>
          {slow && <p className="devcode" role="status">{t.x.smsSlow}</p>}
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
          {joined.byPhone && <p className="small">📞 {t.join.welcomePhone}</p>}
          <ShareButtons compact />
          <div className="row">
            <a className="btn ghost" href="/hero">{t.join.seeNet}</a>
            <button className="btn ghost" onClick={() => { setStep(1); setJoined(null); setNickname(""); setPhone(""); setInPerson(true); setByPhone(false); setRole(""); setLangs([]); }}>{t.join.another}</button>
          </div>
        </>
      )}
    </div>
  );
}
