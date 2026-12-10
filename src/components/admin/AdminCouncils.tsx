"use client";
import { useEffect, useState } from "react";
import type { CouncilInfo } from "@/lib/council";
import { useAdmin } from "./AdminShell";
import { call, pretty } from "./shared";

const url = "/api/admin/councils";
const STATUS = { pending: "Waiting for you", approved: "Approved", rejected: "Not approved" };

/** Super admins only: island councils that registered at /council. */
export default function AdminCouncils() {
  const { say } = useAdmin();
  const [list, setList] = useState<CouncilInfo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { call<{ councils: CouncilInfo[] }>(url).then((d) => setList(d.councils)).catch((e: Error) => setError(e.message)); }, []);

  const set = async (c: CouncilInfo, status: "approved" | "rejected") => {
    const question = status === "approved"
      ? `Approve ${c.name}? Its coordinators will see the phone numbers and homes of people asking for help in ${c.areas.join(", ")}. They are told by SMS.`
      : c.status === "approved" ? `Turn off ${c.name}? Its coordinators can’t see requests any more.` : `Turn down ${c.name}?`;
    if (!confirm(question)) return;
    setBusy(true);
    setError("");
    try {
      setList((await call<{ councils: CouncilInfo[] }>(url, { method: "POST", body: JSON.stringify({ code: c.code, status }) })).councils);
      say(`${c.name} is ${status === "approved" ? "approved" : "off"}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="ad-top"><div><h1>Councils</h1><p>Island councils register at islandhero.org/council. Before approving one, check that it emailed you from the address shown, and that the address is really the council’s.</p></div></div>
      {error && <p className="ad-err" role="alert">{error}</p>}
      {!list && !error && <p className="muted">Loading…</p>}
      {list?.length === 0 && <p className="ad-none">No council has registered yet.</p>}
      <div className="ad-cn">
        {list?.map((c) => (
          <section key={c.code} className="ad-box">
            <h2 className="big">{c.name}</h2>
            <p className={c.status === "pending" ? "ad-own" : "muted"}>{STATUS[c.status]} · {c.code}</p>
            <div><span>Email: <b>{c.email}</b></span><span>Places: {c.areas.join(", ")}</span></div>
            <div>{c.members.map((m) => <span key={m.phone}>{m.name}, <a href={`tel:${m.phone}`}>{pretty(m.phone)}</a>{m.linked ? ", on Telegram" : ""}</span>)}</div>
            <div className="ad-acc">
              {c.status !== "approved" && <button className="btn" disabled={busy} onClick={() => set(c, "approved")}>Approve</button>}
              {c.status !== "rejected" && <button className="btn ghost" disabled={busy} onClick={() => set(c, "rejected")}>{c.status === "approved" ? "Turn off" : "Reject"}</button>}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
