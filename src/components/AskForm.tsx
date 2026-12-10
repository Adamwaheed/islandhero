"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { translateError } from "@/lib/i18n";
import { NEEDS, PLACE_MAX, URGENCIES } from "@/lib/details";
import type { AreaOption } from "@/lib/areas-data";
import IslandPicker from "./IslandPicker";
import { useLang, useT } from "./Lang";
import OtpInput from "./OtpInput";
import RequestStatus from "./RequestStatus";

/** Kinds of help, the most common first, with a start for the sentence for people who can't type much right now. */
const KINDS: [category: string, start: string][] = [
  ["Medical", "I need medical help: "],
  ["Transport", "I need a ride to "],
  ["Food & water", "I need food or water: "],
  ["Flood or fire", "There is a flood or fire: "],
  ["Elderly care", "An older person needs help: "],
  ["Power out", "The power is out: "],
  ["Someone to talk to", "I need someone to talk to"],
  ["Story for a child", "A story for my child, please"],
  ["Other", ""],
];

/** red: a red weather warning is on, so the request goes to phone helpers only (see lib/bot.ts). */
export default function AskForm({ areas, red = false }: { areas: AreaOption[]; red?: boolean }) {
  const t = useT();
  const english = useLang() === "en";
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
        if (msg === translateError("Please verify your phone first.", english ? "en" : "dv")) setMe(null); // session expired: fall back to the code step
        setErr(msg);
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      const r = await api<{ otpId: string; devCode?: string; slow?: boolean }>("/api/otp", { purpose: "request", text, area, phone, ...details });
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
          {slow && <p className="devcode" role="status">{t.x.smsSlow}</p>}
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

  const startOf = (c: string) => (english && KINDS.find(([k]) => k === c)?.[1]) || "";
  const pick = (c: string) => {
    const old = startOf(category);
    const rest = old && text.startsWith(old) ? text.slice(old.length) : text;
    const next = category === c ? "" : c; // tapping it again takes it out
    setCategory(next);
    setText((startOf(next) + rest).slice(0, 600));
    box.current?.focus();
  };

  return (
    <form className="af" onSubmit={(e) => { e.preventDefault(); if (!busy) send(); }}>
      <h1><label htmlFor="need">{t.ask.need}</label></h1>
      <textarea id="need" ref={box} rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.ask.needPh} dir={text ? "auto" : undefined} />
      <div className="af-ch" role="group" aria-label={t.ask.catH}>
        {KINDS.map(([c]) => <button key={c} type="button" aria-pressed={category === c} onClick={() => pick(c)}>{t.ask.catLabels[c]}</button>)}
      </div>
      <div className="af-f">
        <label htmlFor="area">{t.ask.where}</label>
        <IslandPicker id="area" variant="boxed" options={areas} value={area} onChange={setArea} placeholder={english ? t.x.typeIsland : undefined} />
      </div>
      {me ? (
        <p className="af-me">{t.ask.yourPhone}: <b dir="ltr">{me.pretty}</b> <button type="button" className="linkish" onClick={signOut}>{t.ask.notYou}</button></p>
      ) : (
        <div className="af-f">
          <label htmlFor="ph">{t.ask.yourPhone}</label>
          <input id="ph" type="tel" inputMode="tel" autoComplete="tel" placeholder={t.common.phonePh} dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
      )}
      <details className="af-more">
        <summary>{t.x.addDetails}</summary>
        <div>
          <fieldset>
            <legend>{t.ask.urgH}</legend>
            <div className="chips">
              {URGENCIES.map((u) => (
                <label key={u} className={`chip u-${u}`}>
                  <input type="radio" name="urgency" checked={urgency === u} onChange={() => setUrgency(u)} onClick={() => urgency === u && setUrgency("")} />{t.ask.urg[u]}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>{t.ask.withH}</legend>
            <div className="chips">
              {NEEDS.map((n) => (
                <label key={n} className="chip">
                  <input type="checkbox" checked={needs.includes(n)} onChange={(e) => setNeeds(e.target.checked ? [...needs, n] : needs.filter((x) => x !== n))} />{t.ask.with[n]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="af-f">
            <label htmlFor="place">{t.ask.placeH}</label>
            <input id="place" maxLength={PLACE_MAX} value={place} onChange={(e) => setPlace(e.target.value)} placeholder={t.ask.placePh} dir={place ? "auto" : undefined} aria-describedby="place-hint" autoComplete="off" />
            <p id="place-hint" className="vnote">{t.ask.placeHint}</p>
          </div>
        </div>
      </details>
      {red && <p className="stormnote" role="status">{t.ask.storm}</p>}
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" disabled={busy}>{busy ? (me ? t.common.sending : t.common.sendingCode) : t.ask.send}</button>
      <p className="af-n">{me ? t.x.getHelpMe : t.x.getHelpCode}</p>
      <p className="af-n af-terms" dir="ltr">
        IslandHero only connects you with volunteer neighbours. By sending, you agree to the <a href="/terms">Terms of Use</a> and <a href="/privacy">Privacy Policy</a>.
      </p>
    </form>
  );
}
