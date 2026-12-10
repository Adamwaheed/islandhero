"use client";
import { useState } from "react";
import { api } from "@/lib/client";

export default function TelegramSignIn({ token, name }: { token: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    setBusy(true);
    setErr("");
    try {
      await api("/api/signin", { token });
      location.replace("/admin");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <>
      <p className="muted">You are about to sign in as <b>{name}</b> on this device.</p>
      <button className="btn" disabled={busy} onClick={go}>{busy ? "Signing in…" : `Sign in as ${name}`}</button>
      {err && <p className="err" role="alert">{err}</p>}
    </>
  );
}
