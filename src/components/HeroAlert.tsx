"use client";
import { useCallback, useEffect, useState } from "react";
import { ago, api } from "@/lib/client";
import { useT } from "./Lang";

type State = { code: string; text: string; category: string; area: string; createdAt: number; status: string; mine: boolean; declined: boolean; urgency?: string | null; needs?: string; message?: string };

/** One request, for the Hero it was sent to. While it is on screen it tells the server, so admins know someone is looking. */
export default function HeroAlert({ token, initial }: { token: string; initial: State }) {
  const t = useT();
  const [r, setR] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const ping = useCallback(() => {
    if (document.visibilityState === "visible") api<State>(`/api/alert/${token}`, {}).then(setR).catch(() => {});
  }, [token]);
  useEffect(() => {
    ping();
    const id = setInterval(ping, 8000);
    document.addEventListener("visibilitychange", ping);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", ping); };
  }, [ping]);

  const answer = async (a: "accept" | "decline") => {
    setErr(""); setBusy(true);
    try {
      setR(await api<State>(`/api/alert/${token}`, { answer: a }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="muted small" style={{ margin: 0 }} suppressHydrationWarning>{r.code} · {r.category} · {r.area} · {ago(r.createdAt)}</p>
      <h1 style={{ fontSize: 28, margin: "8px 0 20px", overflowWrap: "anywhere" }}>{r.text}</h1>
      {r.status === "open" ? (
        <>
          {r.urgency && t.urgency[r.urgency] && <p><span className={`pill urg-${r.urgency}`}>{t.urgency[r.urgency]}</span></p>}
          {r.needs && <p className="muted">{t.ask.withH} {r.needs.split(",").map((n) => t.ask.with[n] ?? n).join(", ")}</p>}
          {r.declined && <p className="muted">You said not possible. You can still change your mind.</p>}
          <div className="row">
            <button className="btn teal" disabled={busy} onClick={() => answer("accept")}>I can help</button>
            {!r.declined && <button className="btn ghost" disabled={busy} onClick={() => answer("decline")}>Not possible</button>}
          </div>
          <p className="muted small" style={{ margin: "18px 0 0" }}>The IslandHero team can see when you have this page open.</p>
        </>
      ) : (
        <p style={{ margin: 0 }} role="status">
          {r.mine && r.status === "accepted" ? <><b>You are helping with this.</b> Their phone number is in your Telegram chat. Please call them now.</>
            : r.mine && r.status === "done" ? "You completed this. Thank you, Hero."
            : r.status === "accepted" ? "Another Hero is already helping. Thank you for looking."
            : "This request is finished. Thank you for looking."}
        </p>
      )}
      <div className="err" role="alert">{err}</div>
    </>
  );
}
