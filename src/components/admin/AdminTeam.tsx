"use client";
import { type FormEvent, useEffect, useState } from "react";
import type { Admin, Role } from "@/lib/admin";
import { useAdmin } from "./AdminShell";
import { call, pretty } from "./shared";

const req = (method: string, body?: object) =>
  call<{ admins: Admin[] }>("/api/admin/admins", { method, body: body && JSON.stringify(body) }).then((d) => d.admins);
const ROLE: Record<Role, string> = { super: "Super admin", admin: "Admin" };

/** Super admins only: who can use the admin area, and as what. */
export default function AdminTeam({ me }: { me: string }) {
  const { say } = useAdmin();
  const [admins, setAdmins] = useState<Admin[] | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<Role>("admin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { req("GET").then(setAdmins).catch((e: Error) => setError(e.message)); }, []);

  const mine = (a: Admin) => pretty(a.phone) === me;
  const label = (a: Admin) => a.name || (mine(a) ? "You" : pretty(a.phone));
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
    if (await run(() => req("POST", { name, phone, role }), `${name.trim()} is now ${role === "super" ? "a super admin" : "an admin"}`)) { setName(""); setPhone(""); setRole("admin"); }
  };
  const remove = (a: Admin) => {
    if (confirm(`Remove ${label(a)} as ${a.role === "super" ? "a super admin" : "an admin"}? They lose access right away.`))
      run(() => req("DELETE", { phone: a.phone }), `${label(a)} is no longer an admin`);
  };
  const change = (a: Admin, to: Role) => {
    if (to === "super" && !confirm(`Make ${label(a)} a super admin? They can add and remove admins, text everyone, and delete requests for good.`)) return;
    run(() => req("PATCH", { phone: a.phone, role: to }), `${label(a)} is now ${to === "super" ? "a super admin" : "an admin"}`);
  };

  return (
    <>
      <div className="ad-top"><div><h1>Admins</h1><p>Both roles can see every request, phone number and chat.</p></div></div>
      <div className="ad-roles">
        <section className="ad-box"><h2 className="big">Super admin</h2><p>Everything an admin can do, and also: add and remove admins, text everyone by SMS, and delete requests for good.</p></section>
        <section className="ad-box"><h2 className="big">Admin</h2><p>Runs the board, manages all the Heroes, and messages Heroes and people asking for help.</p></section>
      </div>
      <div className="ad-team">
        <div className="ad-table">
          <table style={{ minWidth: 640 }}>
            <thead><tr><th scope="col">Name</th><th scope="col">Mobile number</th><th scope="col">Added</th><th scope="col">Role</th></tr></thead>
            <tbody>
              {admins?.map((a) => (
                <tr key={a.phone}>
                  <th scope="row">{label(a)}</th><td>{pretty(a.phone)}</td>
                  <td>{a.createdAt ? new Date(a.createdAt).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) : "In settings"}</td>
                  <td>
                    {a.fixed || mine(a) ? <span className={a.role === "super" ? "ad-own" : ""}>{ROLE[a.role]}</span> : (
                      <div className="ad-acc">
                        <select className="ad-role" aria-label={`Role of ${label(a)}`} value={a.role} disabled={busy} onChange={(e) => change(a, e.target.value as Role)}>
                          <option value="admin">Admin</option><option value="super">Super admin</option>
                        </select>
                        <button className="ad-link red" disabled={busy} onClick={() => remove(a)} aria-label={`Remove ${label(a)}`}>Remove</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!admins && !error && <p className="ad-none">Loading…</p>}
        </div>
        <form className="ad-box ad-form" onSubmit={add}>
          <h2 className="big">Add someone</h2>
          <label>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" required /></label>
          <label>Mobile number<input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" placeholder="7XXXXXX" autoComplete="off" required /></label>
          <label>Role<select value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="admin">Admin</option><option value="super">Super admin</option></select></label>
          <p className="muted">They sign in with an SMS code sent to this number.</p>
          {error && <p className="ad-err" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>Add {role === "super" ? "super admin" : "admin"}</button>
        </form>
      </div>
    </>
  );
}
