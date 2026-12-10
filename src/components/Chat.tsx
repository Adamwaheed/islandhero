"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";

type Msg = { id: number; sender: "requester" | "hero" | "admin" | "system"; body: string; createdAt: number };
type Data = {
  request: { code: string; text: string; area: string; category: string; status: string; createdAt: number };
  hero: { nickname: string; area: string } | null;
  team: boolean; // an IslandHero admin is in the chat
  open: boolean;
  messages: Msg[];
};

// fixed to Maldives time, so the server and the phone render the same text
const hm = (t: number) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Indian/Maldives" });

/** The requester's side of the live chat. New messages arrive by server-sent events. */
export default function Chat({ token, initial }: { token: string; initial: Data }) {
  const [data, setData] = useState(initial);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const merge = (m: Msg) =>
      setData((d) => (d.messages.some((x) => x.id === m.id) ? d : { ...d, messages: [...d.messages, m] }));
    const es = new EventSource(`/api/chat/${token}/stream`);
    es.onopen = () => {
      setLive(true);
      // catch anything sent while we were reconnecting, and the latest status
      api<Data>(`/api/chat/${token}`).then(setData).catch(() => {});
    };
    es.onmessage = (ev) => {
      const m = JSON.parse(ev.data) as Msg;
      merge(m);
      if (m.sender === "system") api<Data>(`/api/chat/${token}`).then(setData).catch(() => {});
    };
    es.onerror = () => setLive(false);
    return () => es.close();
  }, [token]);

  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [data.messages.length]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setErr(""); setBusy(true);
    try {
      const r = await api<{ message: Msg }>(`/api/chat/${token}`, { body });
      setText("");
      setData((d) => (d.messages.some((x) => x.id === r.message.id) ? d : { ...d, messages: [...d.messages, r.message] }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const { open, team } = data;
  const heroName = data.hero?.nickname ?? "your Hero";
  const other = data.hero ? heroName : team ? "the IslandHero team" : heroName;
  return (
    <div className="chat card strong">
      <header className="chat-h">
        <div className="av">{(data.hero?.nickname ?? "IslandHero").slice(0, 1).toUpperCase()}</div>
        <div className="who">
          <b>{data.hero ? `${data.hero.nickname} from ${data.hero.area}` : team ? "IslandHero team" : "Waiting for a Hero"}</b>
          <span>{data.request.code} · {data.request.category} · {data.request.area}</span>
        </div>
        <span className={`dot ${live ? "on" : ""}`} title={live ? "Live" : "Reconnecting…"}>{live ? "Live" : "…"}</span>
      </header>
      <div className="chat-need">“{data.request.text}”</div>
      <div className="chat-body">
        {data.messages.map((m) =>
          m.sender === "system" ? (
            <div key={m.id} className="sys">{m.body}</div>
          ) : (
            <div key={m.id} className={`msg ${m.sender === "requester" ? "me" : "them"}`}>
              {m.sender !== "requester" && <span className="by">{m.sender === "admin" ? "IslandHero team" : data.hero?.nickname ?? "Hero"}</span>}
              <div className="b">{m.body}</div>
              <span className="at">{hm(m.createdAt)}</span>
            </div>
          ),
        )}
        {data.messages.every((m) => m.sender === "system") && open && (
          <div className="sys">Say hello, or tell {other} anything that helps: where exactly you are, what to bring.</div>
        )}
        <div ref={end} />
      </div>
      {open ? (
        <div className="chat-in">
          <textarea rows={1} maxLength={1000} placeholder={`Message ${other}…`} value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <button className="btn" disabled={busy || !text.trim()} onClick={send} aria-label="Send">Send</button>
        </div>
      ) : (
        <div className="chat-closed">{data.request.status === "done" ? "This request is done, so the chat is closed." : data.request.status === "open" ? "You can chat here once a Hero accepts your request." : "The chat is closed."}</div>
      )}
      {err && <div className="err" style={{ padding: "0 16px 12px" }}>{err}</div>}
    </div>
  );
}
