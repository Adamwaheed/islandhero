"use client";
import { type FormEvent, useEffect, useState } from "react";
import type { Alert, AlertLevel } from "@/lib/alert";
import { useAdmin } from "./AdminShell";
import { call, when } from "./shared";

const LEVELS: [AlertLevel, string][] = [["white", "White alert"], ["yellow", "Yellow advisory"], ["orange", "Orange warning"], ["red", "Red warning"]];
const url = "/api/admin/alert";

/** Super admins only: the weather alert at the top of every page. */
export default function AdminAlert() {
  const { say } = useAdmin();
  const [alert, setAlert] = useState<Alert | null | undefined>(undefined);
  const [level, setLevel] = useState<AlertLevel | "">("");
  const [message, setMessage] = useState("");
  const [shelters, setShelters] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    call<{ alert: Alert | null }>(url).then(({ alert: a }) => {
      setAlert(a);
      if (a) { setLevel(a.level); setMessage(a.message); setShelters(a.shelters); }
    }).catch((e: Error) => setError(e.message));
  }, []);

  const run = async (init: RequestInit, done: string) => {
    setBusy(true);
    setError("");
    try {
      setAlert((await call<{ alert: Alert | null }>(url, init)).alert);
      say(done);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (level === "red" && alert?.level !== "red" && !confirm("Start a red warning? From now on only Heroes who help by phone are alerted about new requests. The others get them when you lower the warning.")) return;
    run({ method: "POST", body: JSON.stringify({ level, message, shelters }) }, "The alert is on every page");
  };
  const clear = async () => {
    if (!confirm(alert?.level === "red" ? "Take the red warning down? Heroes are then alerted about requests that were held back." : "Take the alert down?")) return;
    if (await run({ method: "DELETE" }, "The alert is down")) { setLevel(""); setMessage(""); setShelters(""); }
  };

  return (
    <>
      <div className="ad-top"><div><h1>Weather alert</h1><p>Shown at the top of every page. Please copy the official warning from the Met Service.</p></div></div>
      <div className="ad-wx">
        <form className="ad-box ad-form" onSubmit={save}>
          <h2 className="big">{alert ? "Change the alert" : "Put up an alert"}</h2>
          <fieldset>
            <legend>Colour</legend>
            {LEVELS.map(([k, name]) => <label key={k}><input type="radio" name="level" checked={level === k} onChange={() => setLevel(k)} required /> <i className={`wx a-${k}`} aria-hidden="true" /> {name}</label>)}
          </fieldset>
          {level === "red" && <p className="muted">A red warning keeps Heroes indoors: only those who help by phone are alerted, until you lower it.</p>}
          <label>Message<textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={400} placeholder="Strong winds tonight. Please stay indoors." required /></label>
          <label>Shelters (optional)<textarea rows={2} value={shelters} onChange={(e) => setShelters(e.target.value)} maxLength={400} placeholder="Island school, council hall" /></label>
          {error && <p className="ad-err" role="alert">{error}</p>}
          <button className="btn" disabled={busy || alert === undefined}>{alert ? "Save changes" : "Put it up"}</button>
        </form>
        <section className="ad-box">
          <h2>Showing now</h2>
          {alert === undefined ? <p className="muted">Loading…</p> : alert ? (
            <>
              <div><strong>{LEVELS.find(([k]) => k === alert.level)![1]}</strong><span>{alert.message}</span>{alert.shelters && <span>Shelters: {alert.shelters}</span>}<span className="muted">Since {when(alert.createdAt)}</span></div>
              <button className="btn ghost" disabled={busy} onClick={clear}>Take it down</button>
            </>
          ) : <p className="muted">No alert.</p>}
        </section>
      </div>
    </>
  );
}
