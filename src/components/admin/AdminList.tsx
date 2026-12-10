"use client";
import Link from "next/link";
import { useState } from "react";
import { ago } from "@/lib/client";
import { useAdmin } from "./AdminShell";
import { useFilters } from "./filters";
import { LABEL, STATUSES } from "./shared";

/** Every request in one table, archived ones included on request. */
export default function AdminList() {
  const { rows, remove } = useAdmin();
  const [status, setStatus] = useState("");
  const [archived, setArchived] = useState(false);
  const { shown, inputs } = useFilters(rows);
  const list = shown.filter((r) => (status === "removed" ? r.removedAt : !r.removedAt && (archived || !r.archivedAt) && (!status || r.status === status)));
  const hidden = rows.filter((r) => r.archivedAt && !r.removedAt).length;

  return (
    <>
      <h1>All requests</h1>
      <div className="ad-tools">
        {inputs}
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option>{STATUSES.map((s) => <option key={s.key} value={s.key}>{s.title}</option>)}<option value="removed">Removed</option></select>
        <label className="ad-check"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Show archived{hidden ? ` (${hidden})` : ""}</label>
      </div>
      <div className="ad-table" role="region" aria-label="Requests" tabIndex={0}>
        <table style={{ minWidth: 900 }}>
          <thead><tr><th scope="col">Code</th><th scope="col">Need</th><th scope="col">Type</th><th scope="col">Island</th><th scope="col">Status</th><th scope="col">Hero</th><th scope="col">Posted</th><th scope="col">Public</th></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td>{r.code}</td>
                <th scope="row"><Link href={`/admin/requests/${r.id}`}>{r.text}</Link></th>
                <td>{r.category}</td><td>{r.area}</td>
                <td><span className={`pill p-${r.status}`}>{LABEL[r.status]}</span>{r.archivedAt && <small>Archived</small>}</td>
                <td>{r.hero ?? "None yet"}</td><td suppressHydrationWarning>{ago(r.createdAt)}</td>
                <td>{r.removedAt ? <span className="muted">Removed</span> : <button className="ad-link red" onClick={() => remove(r, "remove")} aria-label={`Remove ${r.code} from the website`}>Remove</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="ad-none">No requests match.</p>}
      </div>
    </>
  );
}
