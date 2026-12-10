"use client";
import { type FormEvent, useEffect, useState } from "react";
import type { Admin } from "@/lib/admin";
import { useAdmin } from "./AdminShell";
import { call, pretty } from "./shared";

const req = (method: string, body?: object) =>
  call<{ admins: Admin[] }>("/api/admin/admins", { method, body: body && JSON.stringify(body) }).then((d) => d.admins);

/** Owners only: who can use the admin area, with a form to add someone. */
export default function AdminTeam({ me }: { me: string }) {
  const { say } = useAdmin();
  const [admins, setAdmins] = useState<Admin[] | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { req("GET").then(setAdmins).catch((e: Error) => setError(e.message)); }, []);

  const label = (a: Admin) => a.name || (pretty(a.phone) === me ? "You" : pretty(a.phone));
  const run = async (work: () => Promise<Admin[]>, done: string) => {
    setBusy(true);
    setError("");
    try {
      setAdmins(await work());
      say(done);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => req("POST", { name, phone }), `${name.trim()} is now an admin`)) { setName(""); setPhone(""); }
  };
  const remove = (a: Admin) => {
    if (confirm(`Remove ${label(a)} as an admin? They lose access right away.`))
      run(() => req("DELETE", { phone: a.phone }), `${label(a)} is no longer an admin`);
  };

  return (
    <>
      <div className="ad-top"><div>
        <h1>Admins</h1>
        <p>Admins see every request, phone number and chat. Only owners can add or remove them.</p>
      </div></div>
      <div className="ad-team">
        <div className="ad-table">
          <table>
            <thead><tr><th scope="col">Name</th><th scope="col">Mobile number</th><th scope="col">Added</th><th scope="col">Access</th></tr></thead>
            <tbody>
              {admins?.map((a) => (
                <tr key={a.phone}>
                  <th scope="row">{label(a)}</th><td>{pretty(a.phone)}</td>
                  <td>{a.createdAt ? new Date(a.createdAt).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) : "In settings"}</td>
                  <td>{a.owner ? <span className="ad-own">Owner</span> : <button className="ad-link red" disabled={busy} onClick={() => remove(a)} aria-label={`Remove ${label(a)}`}>Remove</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!admins && !error && <p className="ad-none">Loading…</p>}
        </div>
        <form className="ad-box ad-form" onSubmit={add}>
          <h2 className="big">Add an admin</h2>
          <label>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" required /></label>
          <label>Mobile number<input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" placeholder="7XXXXXX" autoComplete="off" required /></label>
          <p className="muted">They sign in with an SMS code sent to this number.</p>
          {error && <p className="ad-err" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>Add admin</button>
        </form>
      </div>
    </>
  );
}
