"use client";
import { useCallback, useEffect, useState } from "react";
import type { AreaOption } from "@/lib/areas-data";
import { ago, api } from "@/lib/client";
import { urgencyRank } from "@/lib/details";
import IslandPicker from "./IslandPicker";
import { useT } from "./Lang";
import OtpInput from "./OtpInput";

type Req = {
  code: string; text: string; category: string; area: string; status: string; urgency: string | null; needs: string; place: string;
  phone: string; hero: string | null; heroRole: string | null; alerted: number; createdAt: number; escalated: boolean; storm: number; mergedInto: string | null;
};
type Hero = { id: number; nickname: string; area: string; inPerson: boolean; byPhone: boolean; role: string | null; langs: string };
type State =
  | { state: "signin" }
  | { state: "none"; phone: string }
  | { state: "pending"; council: { code: string; name: string; email: string; areas: string[] }; approvalEmail: string }
  | {
      state: "approved";
      council: { code: string; name: string; areas: string[] };
      me: { name: string; phone: string; telegram: boolean; link: string; qrSvg: string };
      members: { name: string; phone: string; raw: string; telegram: boolean; me: boolean }[];
      contacts: { id: number; kind: string; label: string; phone: string; pretty: string }[];
      requests: Req[];
      heroes: Hero[];
    };

const tel = (pretty: string) => `tel:${pretty.replace(/\s/g, "")}`;

/** Phone + 6-digit code, used both to sign in and to register. */
function CodeStep({ phone, devCode, busy, err, onCode, onBack, onResend }: {
  phone: string; devCode?: string; busy: boolean; err: string; onCode: (c: string) => void; onBack: () => void; onResend: () => void;
}) {
  const T = useT();
  const [reset, setReset] = useState(0);
  useEffect(() => { if (err) setReset((n) => n + 1); }, [err]);
  return (
    <>
      <p className="muted small">{T.council.codeP(phone)}</p>
      {devCode && <p className="devcode">{T.common.devCode} <b>{devCode}</b></p>}
      <OtpInput onComplete={onCode} disabled={busy} resetKey={reset} />
      <div className="err">{err}</div>
      <div className="row">
        <button className="btn ghost" onClick={onBack}>{T.join.change}</button>
        <button className="btn ghost" disabled={busy} onClick={onResend}>{T.common.resend}</button>
      </div>
    </>
  );
}

function SignIn({ onDone }: { onDone: () => void }) {
  const T = useT(); const t = T.council;
  const [phone, setPhone] = useState(""); const [otpId, setOtpId] = useState(""); const [devCode, setDevCode] = useState<string>();
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const send = async () => {
    setErr(""); setBusy(true);
    try { const r = await api<{ otpId: string; devCode?: string }>("/api/otp", { purpose: "login", phone }); setOtpId(r.otpId); setDevCode(r.devCode); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const verify = async (code: string) => {
    setErr(""); setBusy(true);
    try { await api("/api/session", { otpId, code }); onDone(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="card strong pane">
      <h2 className="h3">{t.signinH}</h2>
      <p className="muted small">{t.signinP}</p>
      {!otpId ? (
        <>
          <label className="field"><span className="lbl">{T.common.phone}</span>
            <input inputMode="tel" autoComplete="tel" placeholder={T.common.phonePh} dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
          </label>
          <div className="err">{err}</div>
          <button className="btn block" disabled={busy} onClick={send}>{busy ? T.common.sending : T.common.sendCode}</button>
        </>
      ) : <CodeStep phone={phone} devCode={devCode} busy={busy} err={err} onCode={verify} onBack={() => setOtpId("")} onResend={send} />}
    </div>
  );
}

function Register({ areas, phone0 = "", onDone }: { areas: AreaOption[]; phone0?: string; onDone: () => void }) {
  const T = useT(); const t = T.council;
  const [councilName, setName] = useState(""); const [email, setEmail] = useState(""); const [contact, setContact] = useState("");
  const [places, setPlaces] = useState<string[]>([]); const [pick, setPick] = useState(""); const [phone, setPhone] = useState(phone0.replace(/^\+960\s?/, ""));
  const [otpId, setOtpId] = useState(""); const [devCode, setDevCode] = useState<string>(); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const addPlace = (a: string) => { if (a && !places.includes(a)) setPlaces([...places, a]); setPick(""); };
  const send = async () => {
    setErr("");
    if (!places.length) return setErr(t.errAreas);
    setBusy(true);
    try { const r = await api<{ otpId: string; devCode?: string }>("/api/otp", { purpose: "council", phone, councilName, email, contact, areas: places }); setOtpId(r.otpId); setDevCode(r.devCode); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const verify = async (code: string) => {
    setErr(""); setBusy(true);
    try { await api("/api/council", { otpId, code }); onDone(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="card strong pane">
      <h2 className="h3">{t.newH}</h2>
      <p className="muted small">{t.newP}</p>
      {otpId ? <CodeStep phone={phone} devCode={devCode} busy={busy} err={err} onCode={verify} onBack={() => setOtpId("")} onResend={send} /> : (
        <>
          <label className="field"><span className="lbl">{t.nameL}</span><input maxLength={80} value={councilName} onChange={(e) => setName(e.target.value)} placeholder={t.namePh} dir="auto" /></label>
          <label className="field"><span className="lbl">{t.emailL}</span><input type="email" inputMode="email" dir="ltr" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="council@example.gov.mv" /><span className="small muted">{t.emailHint}</span></label>
          <div className="field"><label className="lbl" htmlFor="c-area">{t.areasL}</label>
            <div className="addrow"><IslandPicker id="c-area" variant="boxed" options={areas} value={pick} onChange={(a) => { setPick(a); if (a) addPlace(a); }} /></div>
            <div className="chips" style={{ marginTop: 8 }}>
              {places.length ? places.map((a) => (
                <button key={a} type="button" className="chip" aria-pressed="true" onClick={() => setPlaces(places.filter((x) => x !== a))} aria-label={`${T.council.remove}: ${a}`}><bdi>{a}</bdi> ✕</button>
              )) : <span className="small muted">{t.noAreas}</span>}
            </div>
          </div>
          <label className="field"><span className="lbl">{t.contactL}</span><input maxLength={60} value={contact} onChange={(e) => setContact(e.target.value)} dir="auto" autoComplete="name" /></label>
          <label className="field"><span className="lbl">{t.phoneL}</span><input inputMode="tel" autoComplete="tel" placeholder={T.common.phonePh} dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <div className="err">{err}</div>
          <button className="btn block teal" disabled={busy} onClick={send}>{busy ? T.common.sending : t.send}</button>
        </>
      )}
    </div>
  );
}

function Pending({ s }: { s: Extract<State, { state: "pending" }> }) {
  const t = useT().council;
  const { council: c, approvalEmail: to } = s;
  const mail = `mailto:${to}?subject=${encodeURIComponent(`Approve ${c.code}`)}&body=${encodeURIComponent(`Please approve ${c.name} (${c.code}) on IslandHero.\nPlaces: ${c.areas.join(", ")}\n`)}`;
  return (
    <div className="card strong pane pending">
      <h2 className="h3">⏳ {t.pendingH}</h2>
      <p className="ci-name"><bdi>{c.name}</bdi> · <bdi>{c.code}</bdi></p>
      <p className="small muted"><bdi>{c.areas.join(", ")}</bdi></p>
      {to ? (
        <>
          <p>{t.pendingP(c.code)}</p>
          <ol className="steps-list">
            <li>{t.step1(c.email)}</li>
            <li><b dir="ltr">{t.step2(to)}</b></li>
            <li>{t.step3(c.code)}</li>
          </ol>
          <p><a className="btn" href={mail}>✉️ {t.emailBtn}</a></p>
        </>
      ) : <p>{t.noEmail}</p>}
      <p className="small muted">{t.pendingNote}</p>
    </div>
  );
}

function RequestCard({ r, all, heroes, act }: { r: Req; all: Req[]; heroes: Hero[]; act: (a: Record<string, unknown>, confirm?: string) => Promise<boolean> }) {
  const T = useT(); const t = T.council;
  const [hero, setHero] = useState(""); const [dup, setDup] = useState(""); const [note, setNote] = useState("");
  const forHere = heroes.filter((h) => h.byPhone || h.area === r.area);
  const others = all.filter((x) => x.code !== r.code && (x.status === "open" || x.status === "accepted"));
  return (
    <article className={`creq st-${r.status}`}>
      <div className="m">
        <b>{r.code}</b>
        <span className="pills">
          {r.urgency && T.urgency[r.urgency] && r.status === "open" && <span className={`pill urg-${r.urgency}`}>{T.urgency[r.urgency]}</span>}
          {r.escalated && r.status === "open" && <span className="pill urg-now">⏰ {t.escalated}</span>}
          <span className={`pill p-${r.status}`}>{T.status[r.status]}</span>
        </span>
      </div>
      <p className="small muted"><span>{T.cats[r.category] ?? r.category}</span> · <bdi>{r.area}</bdi> · {ago(r.createdAt, T)} · {t.alerted(r.alerted)}</p>
      {r.storm === 1 && r.status === "open" && <p className="small">🔴 {t.stormHeld}</p>}
      <p className="t" dir="auto">{r.text}</p>
      <dl className="cdetails">
        <dt>{t.phone}</dt><dd><a href={tel(r.phone)} dir="ltr">{r.phone}</a></dd>
        {r.place && <><dt>{t.place}</dt><dd dir="auto">{r.place}</dd></>}
        {r.needs && <><dt>{t.withThem}</dt><dd>{r.needs.split(",").map((n) => T.ask.with[n] ?? n).join(", ")}</dd></>}
        {r.hero && <><dt>{t.hero}</dt><dd><bdi>{r.hero}</bdi>{r.heroRole && <> · {T.roleSelf(T.roles[r.heroRole] ?? r.heroRole)}</>}</dd></>}
        {r.mergedInto && <><dt>↪</dt><dd>{t.sameAs(r.mergedInto)}</dd></>}
      </dl>
      {r.status === "open" && (
        <div className="cact">
          <div className="addrow">
            <select value={hero} onChange={(e) => setHero(e.target.value)} aria-label={t.sendTo}>
              <option value="">{t.choose}</option>
              {forHere.map((h) => <option key={h.id} value={h.id}>{h.nickname} · {h.area}{h.byPhone ? " · 📞" : ""}{h.role ? ` · ${T.roles[h.role] ?? h.role}` : ""}</option>)}
            </select>
            <button className="btn teal" disabled={!hero} onClick={async () => { if (await act({ action: "sendToHero", code: r.code, heroId: Number(hero) })) { setNote(t.sent); setHero(""); } }}>{t.sendBtn}</button>
          </div>
          {note && <p className="small ok-note">{note}</p>}
        </div>
      )}
      {(r.status === "open" || r.status === "accepted") && (
        <div className="cact row">
          {r.status === "accepted" && <button className="btn ghost" onClick={() => act({ action: "reopen", code: r.code })}>🔁 {t.reopen}</button>}
          <button className="btn ghost" onClick={() => act({ action: "close", code: r.code }, t.confirmClose)}>✓ {t.close}</button>
          {others.length > 0 && (
            <span className="addrow">
              <select value={dup} onChange={(e) => setDup(e.target.value)} aria-label={t.dupOf}>
                <option value="">{t.dupOf}</option>
                {others.map((x) => <option key={x.code} value={x.code}>{x.code} · {x.text.slice(0, 40)}</option>)}
              </select>
              <button className="btn ghost" disabled={!dup} onClick={() => act({ action: "duplicate", code: r.code, of: dup }, t.confirmClose)}>{t.dupBtn}</button>
            </span>
          )}
        </div>
      )}
    </article>
  );
}

function Dashboard({ s, reload }: { s: Extract<State, { state: "approved" }>; reload: () => void }) {
  const T = useT(); const t = T.council;
  const [tab, setTab] = useState<"open" | "accepted" | "closed">("open");
  const [err, setErr] = useState("");
  const [kind, setKind] = useState("focal"); const [label, setLabel] = useState(""); const [cphone, setCphone] = useState("");
  const [mname, setMname] = useState(""); const [mphone, setMphone] = useState("");
  const act = async (a: Record<string, unknown>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return false;
    setErr("");
    try { await api("/api/council/action", a); reload(); return true; } catch (e) { setErr((e as Error).message); return false; }
  };
  const list = s.requests.filter((r) => (tab === "closed" ? r.status === "done" || r.status === "cancelled" : r.status === tab))
    .sort((a, b) => (tab === "open" ? (Number(b.escalated) - Number(a.escalated)) || urgencyRank(a.urgency) - urgencyRank(b.urgency) : 0) || b.createdAt - a.createdAt);
  const count = (k: string) => s.requests.filter((r) => (k === "closed" ? r.status === "done" || r.status === "cancelled" : r.status === k)).length;
  return (
    <div className="cdash">
      <header className="cdash-h">
        <div>
          <h2>{s.council.name} <span className="muted small">{s.council.code}</span></h2>
          <p className="small muted">{t.places}: <bdi>{s.council.areas.join(", ")}</bdi></p>
        </div>
        <a className="btn ghost" href="/api/council/export">⬇ {t.csv}</a>
      </header>
      {err && <p className="err" role="alert">{err}</p>}
      {!s.me.telegram ? (
        <section className="card pane tgcard">
          <div className="qr">
            <div className="code" dangerouslySetInnerHTML={{ __html: s.me.qrSvg }} />
            <div style={{ flex: 1, minWidth: 200 }}>
              <h3 className="h3">{t.tgH}</h3>
              <p className="small muted">{t.tgP}</p>
              <a className="btn ghost" href={s.me.link} target="_blank" rel="noreferrer">{t.tgOpen}</a>
            </div>
          </div>
        </section>
      ) : <p className="ok-note">✅ {t.tgOn}</p>}

      <section className="card pane">
        <h3 className="h3">{t.reqH}</h3>
        <div className="chips" role="tablist">
          {(["open", "accepted", "closed"] as const).map((k) => (
            <button key={k} role="tab" type="button" className="chip" aria-pressed={tab === k} aria-selected={tab === k} onClick={() => setTab(k)}>{t.tabs[k]} ({count(k)})</button>
          ))}
        </div>
        <div className="creqs">{list.length ? list.map((r) => <RequestCard key={r.code} r={r} all={s.requests} heroes={s.heroes} act={act} />) : <p className="muted">{t.noReq}</p>}</div>
      </section>

      <div className="cgrid">
        <section className="card pane">
          <h3 className="h3">{t.contactsH}</h3>
          <p className="small muted">{t.contactsP}</p>
          <ul className="clist">
            {s.contacts.length ? s.contacts.map((c) => (
              <li key={c.id}><span><b>{t.kinds[c.kind]}</b> · <bdi>{c.label}</bdi> · <a href={tel(c.pretty)} dir="ltr">{c.pretty}</a></span>
                <button className="linkish" onClick={() => act({ action: "removeContact", id: c.id })}>{t.remove}</button></li>
            )) : <li className="muted small">{t.noContacts}</li>}
          </ul>
          <div className="chips">
            {(["focal", "taskforce"] as const).map((k) => (
              <label key={k} className="chip"><input type="radio" name="ckind" checked={kind === k} onChange={() => setKind(k)} />{t.kinds[k]}</label>
            ))}
          </div>
          <div className="addrow" style={{ marginTop: 8 }}>
            <input aria-label={t.labelL} placeholder={t.labelPh} value={label} onChange={(e) => setLabel(e.target.value)} dir="auto" maxLength={60} />
            <input aria-label={T.common.phone} placeholder={T.common.phonePh} value={cphone} onChange={(e) => setCphone(e.target.value)} dir="ltr" inputMode="tel" />
            <button className="btn teal" onClick={async () => { if (await act({ action: "addContact", kind, label, phone: cphone })) { setLabel(""); setCphone(""); } }}>{t.add}</button>
          </div>
        </section>

        <section className="card pane">
          <h3 className="h3">{t.membersH}</h3>
          <p className="small muted">{t.membersP}</p>
          <ul className="clist">
            {s.members.map((m) => (
              <li key={m.raw}><span><bdi>{m.name}</bdi> · <span dir="ltr">{m.phone}</span>{m.telegram && " · ✈️"}{m.me && <span className="muted"> ({t.you})</span>}</span>
                {!m.me && <button className="linkish" onClick={() => act({ action: "removeMember", phone: m.raw })}>{t.remove}</button>}</li>
            ))}
          </ul>
          <div className="addrow">
            <input aria-label={t.contactL} placeholder={t.contactL} value={mname} onChange={(e) => setMname(e.target.value)} dir="auto" maxLength={60} />
            <input aria-label={T.common.phone} placeholder={T.common.phonePh} value={mphone} onChange={(e) => setMphone(e.target.value)} dir="ltr" inputMode="tel" />
            <button className="btn teal" onClick={async () => { if (await act({ action: "addMember", name: mname, phone: mphone })) { setMname(""); setMphone(""); } }}>{t.add}</button>
          </div>
        </section>
      </div>

      <section className="card pane">
        <h3 className="h3">{t.heroesH} ({s.heroes.length})</h3>
        <p className="small muted">{t.heroesP}</p>
        {s.heroes.length ? (
          <ul className="clist heroes">
            {s.heroes.map((h) => (
              <li key={h.id}><span><b><bdi>{h.nickname}</bdi></b> · <bdi>{h.area}</bdi></span>
                <span className="small muted">{[h.inPerson && `🚶 ${t.inPerson}`, h.byPhone && `📞 ${t.byPhone}`, h.role && T.roleSelf(T.roles[h.role] ?? h.role)].filter(Boolean).join(" · ")}</span></li>
            ))}
          </ul>
        ) : <p className="muted small">{t.noHeroes}</p>}
      </section>
    </div>
  );
}

/** /council: sign in, register a council, wait for approval, or the dashboard. */
export default function CouncilApp({ areas }: { areas: AreaOption[] }) {
  const T = useT();
  const [s, setS] = useState<State | null>(null);
  const [registering, setRegistering] = useState(false);
  const load = useCallback(() => { api<State>("/api/council").then(setS).catch(() => setS({ state: "signin" })); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (s?.state !== "approved" && s?.state !== "pending") return;
    const id = setInterval(load, 20000);
    return () => clearInterval(id);
  }, [s?.state, load]);

  if (!s) return <p className="muted">{T.common.loading}</p>;
  if (s.state === "approved") return <Dashboard s={s} reload={load} />;
  if (s.state === "pending") return <Pending s={s} />;
  if (s.state === "none") return <Register areas={areas} phone0={s.phone} onDone={load} />;
  return (
    <div className="safe-grid">
      <SignIn onDone={load} />
      {registering ? <Register areas={areas} onDone={load} /> : (
        <div className="card pane">
          <h2 className="h3">{T.council.newH}</h2>
          <p className="muted small">{T.council.newP}</p>
          <button className="btn teal" onClick={() => setRegistering(true)}>{T.council.newBtn}</button>
        </div>
      )}
    </div>
  );
}
