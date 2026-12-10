"use client";
import Link from "next/link";
import LogoIcon from "@/components/LogoIcon";
import Presence from "@/components/Presence";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AdminRequest } from "@/lib/admin";
import AdminOutcome, { type OutcomeAnswer } from "./AdminOutcome";
import { call, LABEL, type Status } from "./shared";

type ArchiveBody = { ids?: number[]; archived?: boolean; clear?: Status };
type Admin = {
  rows: AdminRequest[];
  owner: boolean;
  say: (m: string) => void;
  /** Change a request's status; finishing one asks how it was resolved. Same status again: change that answer. */
  move: (id: number, status: Status) => Promise<boolean>;
  /** Take a request off the public site, put it back, or delete it for good. Resolves true once done. */
  remove: (r: AdminRequest, action: "remove" | "restore" | "delete") => Promise<boolean>;
  archive: (body: ArchiveBody, msg: (n: number) => string) => Promise<void>;
};

const Ctx = createContext<Admin | null>(null);
export function useAdmin(): Admin {
  const a = useContext(Ctx);
  if (!a) throw new Error("useAdmin needs AdminShell");
  return a;
}

const icon = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

/** The admin area's frame: side menu, plus the live list of requests that every admin page shares. */
export default function AdminShell({ initial, unread, groupUnread, councils, me, owner, children }: { initial: AdminRequest[]; unread: number; groupUnread: number; councils: number; me: string; owner: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const [rows, setRows] = useState(initial);
  const [replies, setReplies] = useState(unread); // Heroes with unread messages
  const [posts, setPosts] = useState(groupUnread); // unread in group chats
  const [toast, setToast] = useState("");
  const [, tick] = useState(0);
  const [asking, setAsking] = useState<{ request: AdminRequest; status: "done" | "cancelled"; answer: (a: OutcomeAnswer | null) => void } | null>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  useEffect(() => {
    const load = () => call<{ requests: AdminRequest[]; heroesUnread: number; groupsUnread: number }>("/api/admin/requests").then((d) => { setRows(d.requests); setReplies(d.heroesUnread); setPosts(d.groupsUnread); }).catch(() => {});
    const a = setInterval(load, 5000), b = setInterval(() => tick((n) => n + 1), 30000); // b keeps "14 min" moving
    return () => { clearInterval(a); clearInterval(b); };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const move = useCallback(async (id: number, status: Status) => {
    const before = rowsRef.current.find((r) => r.id === id);
    const finishing = status === "done" || status === "cancelled";
    if (!before || (before.status === status && !finishing)) return false;
    if (status === "open" && before.heroId && !confirm(`Reopen ${before.code}? ${before.hero} is unassigned and the Heroes on ${before.area} are alerted again.`)) return false;
    let end: OutcomeAnswer | null = null;
    if (finishing) {
      end = await new Promise<OutcomeAnswer | null>((answer) => setAsking({ request: before, status, answer }));
      setAsking(null);
      if (!end) return false;
    }
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status } : r)));
    try {
      const d = await call<{ request: AdminRequest }>(`/api/admin/requests/${id}`, { method: "PATCH", body: JSON.stringify({ status, ...end }) });
      setRows((rs) => rs.map((r) => (r.id === id ? d.request : r)));
      setToast(before.status === status ? "Saved" : `${d.request.code} moved to ${LABEL[status]}`);
      return true;
    } catch (e) {
      setRows((rs) => rs.map((r) => (r.id === id ? before : r)));
      setToast((e as Error).message);
      return false;
    }
  }, []);

  const archive = useCallback(async (body: ArchiveBody, msg: (n: number) => string) => {
    try {
      const d = await call<{ changed: number; requests: AdminRequest[] }>("/api/admin/requests", { method: "POST", body: JSON.stringify(body) });
      setRows(d.requests);
      setToast(msg(d.changed));
    } catch (e) {
      setToast((e as Error).message);
    }
  }, []);

  const remove = useCallback(async (r: AdminRequest, action: "remove" | "restore" | "delete") => {
    if (action === "remove" && !confirm(`Remove ${r.code} from the website? The public can’t see it any more, it is closed, and its text is taken out of the Heroes’ Telegram alerts.`)) return false;
    if (action === "delete" && !confirm(`Delete ${r.code} and its chat for good? This can’t be undone.`)) return false;
    try {
      const d = await call<{ requests: AdminRequest[] }>(`/api/admin/requests/${r.id}/remove`, { method: "POST", body: JSON.stringify({ action }) });
      setRows(d.requests);
      setToast(`${r.code} ${action === "remove" ? "removed from the website" : action === "restore" ? "is public again" : "deleted"}`);
      return true;
    } catch (e) {
      setToast((e as Error).message);
      return false;
    }
  }, []);

  const signOut = async () => {
    try {
      await call("/api/session", { method: "DELETE" });
      location.href = "/me";
    } catch (e) {
      setToast((e as Error).message);
    }
  };

  const value = useMemo(() => ({ rows, say: setToast, owner, move, archive, remove }), [rows, owner, move, archive, remove]);
  const waiting = rows.filter((r) => r.status === "open" && !r.archivedAt).length;
  const at = path.startsWith("/admin/admins") ? "admins" : path.startsWith("/admin/heroes") ? "heroes" : path.startsWith("/admin/groups") ? "groups" : path.startsWith("/admin/sms") ? "sms" : path.startsWith("/admin/alert") ? "alert" : path.startsWith("/admin/councils") ? "councils" : path.startsWith("/admin/telegram") ? "telegram" : path === "/admin/requests" ? "list" : "board";
  const on = (k: string) => (at === k ? "page" : undefined);

  return (
    <Ctx.Provider value={value}>
      <Presence />
      <div className="ad" lang="en" dir="ltr">
        <aside className="ad-side">
          <Link href="/admin" className="ad-logo">
            <LogoIcon size={40} />
            <span><b>IslandHero</b><small>Admin</small></span>
          </Link>
          <nav className="ad-nav" aria-label="Admin">
            <Link href="/admin" aria-current={on("board")}>
              <svg {...icon}><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="10" rx="1.5" /><rect x="17" y="4" width="4" height="13" rx="1.5" /></svg>
              <span>Board</span>{waiting > 0 && <i className="ad-n" aria-label={`${waiting} waiting`}>{waiting}</i>}
            </Link>
            <Link href="/admin/requests" aria-current={on("list")}>
              <svg {...icon}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>
              <span>All requests</span>
            </Link>
            <Link href="/admin/heroes" aria-current={on("heroes")}>
              <svg {...icon}><circle cx="9" cy="8" r="4" /><path d="M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 4.2a4 4 0 0 1 0 7.6M22 21v-1a6 6 0 0 0-4-5.6" /></svg>
              <span>Heroes</span>{replies > 0 && <i className="ad-n" aria-label={`${replies} with new messages`}>{replies}</i>}
            </Link>
            <Link href="/admin/groups" aria-current={on("groups")}>
              <svg {...icon}><path d="M4 4h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-5 4V4z" /><path d="M9 18h7l5 3V10" /></svg>
              <span>Group chat</span>{posts > 0 && <i className="ad-n" aria-label={`${posts} new group messages`}>{posts}</i>}
            </Link>
            {owner && (
              <Link href="/admin/sms" aria-current={on("sms")}>
                <svg {...icon}><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M10 18h4" /></svg>
                <span>SMS</span>
              </Link>
            )}
            {owner && (
              <Link href="/admin/alert" aria-current={on("alert")}>
                <svg {...icon}><path d="M12 4l9 16H3zM12 10v4M12 17h.01" /></svg>
                <span>Weather</span>
              </Link>
            )}
            {owner && (
              <Link href="/admin/councils" aria-current={on("councils")}>
                <svg {...icon}><path d="M3 10l9-6 9 6M5 10v9M10 10v9M14 10v9M19 10v9M3 20h18" /></svg>
                <span>Councils</span>{councils > 0 && <i className="ad-n" aria-label={`${councils} waiting for approval`}>{councils}</i>}
              </Link>
            )}
            {owner && (
              <Link href="/admin/admins" aria-current={on("admins")}>
                <svg {...icon}><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></svg>
                <span>Admins</span>
              </Link>
            )}
          </nav>
          <div className="ad-me">
            <div><b>{me}</b><small>{owner ? "Super admin" : "Admin"}</small></div>
            <Link href="/admin/telegram">Telegram alerts</Link>
            <a href="/">View public site</a>
            <button onClick={signOut}>Sign out</button>
          </div>
        </aside>
        <main className="ad-main">{children}</main>
      </div>
      {asking && <AdminOutcome request={asking.request} status={asking.status} onAnswer={asking.answer} />}
      {toast && <div className="toast2" role="status">{toast}</div>}
    </Ctx.Provider>
  );
}
