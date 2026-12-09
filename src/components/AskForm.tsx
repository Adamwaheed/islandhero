"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { NEEDS, PLACE_MAX, URGENCIES } from "@/lib/details";
import type { AreaOption } from "@/lib/areas-data";
import IslandPicker from "./IslandPicker";
import { useT } from "./Lang";
import OtpInput from "./OtpInput";
import RequestStatus from "./RequestStatus";

/** Category buttons, in the order people under stress are most likely to need them. */
const CAT_BUTTONS = ["Flood or fire", "Food & water", "Medical", "Someone to talk to", "Story for a child", "Transport", "Elderly care", "Power out", "Other"];

/** red: a red weather warning is on, so the request goes to phone helpers only (see lib/bot.ts). */
export default function AskForm({ areas, red = false }: { areas: AreaOption[]; red?: boolean }) {
  const t = useT();
  const [step, setStep] = useState<"form" | "otp" | "live">("form");
  const [text, setText] = useState("");
  const [area, setArea] = useState("");
  const [phone, setPhone] = useState("");
  // optional details (see lib/details.ts)
  const [category, setCategory] = useState("");
  const [urgency, setUrgency] = useState("");
  const [needs, setNeeds] = useState<string[]>([]);
  const [place, setPlace] = useState("");
  const details = { category: category || undefined, urgency: urgency || undefined, needs, place };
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

  const send = async () => {
    setErr("");
    if (text.trim().length < 8) return setErr(t.ask.errShort);
    if (!area) return setErr(t.ask.errArea);
    setBusy(true);
    if (me) {
      // already verified on this device: post straight away
      try {
        const r = await api<{ code: string }>("/api/requests", { text, area, ...details });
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
      const r = await api<{ otpId: string; devCode?: string }>("/api/otp", { purpose: "request", text, area, phone, ...details });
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
            <a className="btn ghost" href="/me">{t.ask.seeAll}</a>
            <button className="btn ghost" onClick={() => { setText(""); setCode(""); setCategory(""); setUrgency(""); setNeeds([]); setPlace(""); setStep("form"); }}>{t.ask.newReq}</button>
          </div>
        </div>
      </div>
    );

  if (step === "otp")
    return (
      <div className="card strong">
        <div className="pane">
          <h3 style={{ fontSize: 22 }}>{t.ask.codeH}</h3>
          <p className="muted small" style={{ margin: "6px 0 0" }}>
            {t.ask.codeP(phone)}
          </p>
          {devCode && <p className="devcode">{t.common.devCode} <b>{devCode}</b></p>}
          <OtpInput onComplete={verify} disabled={busy} resetKey={otpReset} />
          <div className="err">{err}</div>
          <div className="row">
            <button className="btn ghost" onClick={() => setStep("form")}>{t.ask.edit}</button>
            <button className="btn ghost" disabled={busy} onClick={send}>{t.common.resend}</button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="card strong">
      <fieldset className="seg">
        <legend className="lbl">{t.ask.catH} <span className="opt">{t.ask.optional}</span></legend>
        <div className="chips">
          {CAT_BUTTONS.map((c) => (
            <button key={c} type="button" className="chip" aria-pressed={category === c}
              onClick={() => setCategory(category === c ? "" : c)}>
              {t.ask.catLabels[c]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="seg">
        <label htmlFor="need">{t.ask.need}</label>
        <div className="need">
          <textarea id="need" rows={4} maxLength={600} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={t.ask.needPh} dir="auto" aria-describedby="need-hint" />
        </div>
        <p id="need-hint" className="vnote">{t.ask.needHint}</p>
      </div>
      <fieldset className="seg">
        <legend className="lbl">{t.ask.urgH} <span className="opt">{t.ask.optional}</span></legend>
        <div className="chips">
          {URGENCIES.map((u) => (
            <label key={u} className={`chip u-${u}`}>
              <input type="radio" name="urgency" value={u} checked={urgency === u}
                onChange={() => setUrgency(u)} onClick={() => urgency === u && setUrgency("")} />
              {t.ask.urg[u]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="seg">
        <legend className="lbl">{t.ask.withH} <span className="opt">{t.ask.optional}</span></legend>
        <div className="chips">
          {NEEDS.map((n) => (
            <label key={n} className="chip">
              <input type="checkbox" checked={needs.includes(n)}
                onChange={(e) => setNeeds(e.target.checked ? [...needs, n] : needs.filter((x) => x !== n))} />
              {t.ask.with[n]}
            </label>
          ))}
        </div>
        <p className="vnote">{t.ask.withHint}</p>
      </fieldset>
      <div className="seg">
        <label htmlFor="place">{t.ask.placeH} <span className="opt">{t.ask.optional}</span></label>
        <input id="place" maxLength={PLACE_MAX} value={place} onChange={(e) => setPlace(e.target.value)}
          placeholder={t.ask.placePh} dir="auto" aria-describedby="place-hint" autoComplete="off" />
        <p id="place-hint" className="vnote">🔒 {t.ask.placeHint}</p>
      </div>
      <div className="row2">
        <div className="seg">
          <label htmlFor="area">{t.ask.where}</label>
          <IslandPicker id="area" options={areas} value={area} onChange={setArea} />
        </div>
        {me ? (
          <div className="seg signed">
            <span className="lbl">{t.ask.yourPhone}</span>
            <bdi>{me.pretty}</bdi>
            <span className="small muted"> · {t.ask.verified} · <button type="button" className="linkish" onClick={signOut}>{t.ask.notYou}</button></span>
          </div>
        ) : (
        <div className="seg">
          <label htmlFor="ph">{t.ask.yourPhone}</label>
          <input id="ph" inputMode="tel" autoComplete="tel" placeholder={t.common.phonePh} dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        )}
      </div>
      <div className="foot">
        {red && <p className="stormnote" role="status">🔴 {t.ask.storm}</p>}
        <div className="err">{err}</div>
        <button className="btn" disabled={busy} onClick={send}>{busy ? (me ? t.common.sending : t.common.sendingCode) : t.ask.send}</button>
      </div>
    </div>
  );
}
