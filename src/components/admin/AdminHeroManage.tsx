"use client";
import { type FormEvent, useState } from "react";
import IslandPicker from "@/components/IslandPicker";
import type { AreaOption } from "@/lib/areas-data";
import type { AdminHero } from "@/lib/hero-chat";
import { useAdmin } from "./AdminShell";
import { call } from "./shared";

/** Change a Hero's name or island, pause their alerts, or take them out. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function AdminHeroManage({ hero: h, areas, onChange }: { hero: AdminHero; areas: AreaOption[]; onChange: (detail: any) => void }) {
  const { say } = useAdmin();
  const [nickname, setNickname] = useState(h.nickname);
  const [area, setArea] = useState(h.area);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const post = async (body: object, done: string) => {
    setBusy(true);
    setErr("");
    try {
      onChange(await call(`/api/admin/heroes/${h.id}/manage`, { method: "POST", body: JSON.stringify(body) }));
      say(done);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const save = (e: FormEvent) => { e.preventDefault(); post({ action: "save", nickname, area }, "Saved"); };
  const remove = () => {
    if (confirm(`Remove ${h.nickname}? They get no more alerts or messages, and can’t rejoin with this number. You can put them back later.`)) post({ action: "remove" }, `${h.nickname} was removed`);
  };
  const changed = nickname.trim() !== h.nickname || area !== h.area;

  if (h.removed)
    return (
      <section className="ad-box">
        {err && <p className="ad-err" role="alert">{err}</p>}
        <button className="btn ghost" disabled={busy} onClick={() => post({ action: "restore" }, `${h.nickname} is a Hero again`)}>Put back as a Hero</button>
      </section>
    );
  return (
    <form className="ad-box ad-form" onSubmit={save}>
      <h2 className="big">Manage</h2>
      <label>Name<input value={nickname} onChange={(e) => setNickname(e.target.value)} minLength={2} maxLength={24} required /></label>
      <div className="field"><label htmlFor="hero-area">Island</label><IslandPicker id="hero-area" variant="boxed" options={areas} value={area} onChange={setArea} /></div>
      {err && <p className="ad-err" role="alert">{err}</p>}
      <button className="btn" disabled={busy || !changed || !area}>Save</button>
      <div className="ad-mg">
        {h.paused
          ? <button type="button" className="ad-link" disabled={busy} onClick={() => post({ action: "resume" }, `${h.nickname} gets alerts again`)}>Resume alerts</button>
          : <button type="button" className="ad-link" disabled={busy} onClick={() => post({ action: "pause" }, `${h.nickname}’s alerts are paused`)}>Pause alerts</button>}
        <button type="button" className="ad-link red" disabled={busy} onClick={remove}>Remove Hero</button>
      </div>
    </form>
  );
}
