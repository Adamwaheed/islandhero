"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";

/*
 * Telegram simulator — for development without a bot token.
 * Messages are produced by the exact same bot code (src/lib/bot.ts) that the real webhook uses.
 */
type Hero = { id: number; nickname: string; area: string; token: string; chatId: string | null };
type Msg = { id: number; text: string; buttons: string | null; at: number; editedAt: number | null };
type Sms = { phone: string; message: string; at: number };

const chatFor = (h: Hero) => h.chatId || `dev-${h.id}`;
const tm = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Telegram HTML → React: we only ever send <b> and line breaks, so render <b> safely and keep the rest as text. */
function Html({ html }: { html: string }) {
  const parts = html.split(/(<b>.*?<\/b>)/g);
  const un = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  return <>{parts.map((p, i) => (p.startsWith("<b>") ? <b key={i}>{un(p.slice(3, -4))}</b> : <span key={i}>{un(p)}</span>))}</>;
}

export default function Simulator() {
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [sel, setSel] = useState<Hero | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [sms, setSms] = useState<Sms[]>([]);
  const [toast, setToast] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async (chat?: string) => {
    try {
      const d = await api<{ heroes: Hero[]; messages: Msg[]; sms: Sms[] }>(`/api/dev/telegram${chat ? `?chat=${encodeURIComponent(chat)}` : ""}`);
      setHeroes(d.heroes); setMsgs(d.messages); setSms(d.sms); setErr("");
      return d.heroes;
    } catch (e) { setErr((e as Error).message); return []; }
  }, []);

  // first load; ?start=<token> jumps straight to that Hero
  useEffect(() => {
    load().then((hs) => {
      const t = new URLSearchParams(location.search).get("start");
      const h = hs.find((x) => x.token === t) || hs[0];
      if (h) setSel(h);
    });
  }, [load]);

  useEffect(() => {
    if (!sel) return;
    load(chatFor(sel));
    const id = setInterval(() => load(chatFor(sel)), 2500);
    return () => clearInterval(id);
  }, [sel, load]);

  const post = async (body: Record<string, unknown>) => {
    const r = await api<{ reply?: string }>("/api/dev/telegram", body);
    if (r.reply) { setToast(r.reply); setTimeout(() => setToast(""), 3000); }
    const hs = await load(sel ? chatFor(sel) : undefined);
    if (sel) setSel(hs.find((h) => h.id === sel.id) || sel);
  };

  return (
    <main className="band">
      <div className="wrap">
        <h2>Telegram simulator</h2>
        <p className="muted">No bot token is set, so bot messages land here instead of Telegram. The buttons run the same code as the real bot. {err && <b className="err">{err}</b>}</p>
        <div className="sim">
          <div className="list">
            <span className="lbl">Heroes</span>
            {heroes.map((h) => (
              <button key={h.id} className="hero" aria-pressed={sel?.id === h.id} onClick={() => setSel(h)}>
                <b>{h.nickname}</b> · {h.area}<br />
                <span className="small muted">{h.chatId ? "Subscribed" : "Has not pressed Start"}</span>
              </button>
            ))}
            {!heroes.length && <p className="small muted">No Heroes yet. Join on the home page first.</p>}
          </div>

          <div className="chat">
            <div className="tb">{sel ? `IslandHero bot · as ${sel.nickname}` : "Choose a Hero"}</div>
            <div className="msgs">
              {sel && !sel.chatId && (
                <button className="btn teal" onClick={() => post({ chat: chatFor(sel), start: sel.token })}>Press Start</button>
              )}
              {msgs.map((m) => {
                const kb = m.buttons ? (JSON.parse(m.buttons) as { text: string; data?: string; url?: string }[][]) : [];
                return (
                  <div key={m.id} style={{ display: "grid", gap: 6 }}>
                    <div className="msg"><Html html={m.text} /><div className="small" style={{ textAlign: "right", color: "#8a8a8a" }}>{m.editedAt ? "edited " : ""}{tm(m.editedAt || m.at)}</div></div>
                    {kb.flat().length > 0 && (
                      <div className="kb">
                        {kb.flat().map((b) => (
                          b.url ? <a key={b.url} href={b.url} target="_blank" rel="noreferrer">{b.text}</a> : <button key={b.data} onClick={() => post({ chat: chatFor(sel!), data: b.data, messageId: m.id })}>{b.text}</button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {toast && <div className="msg" style={{ alignSelf: "center", background: "#222", color: "#fff" }}>{toast}</div>}
            </div>
            {sel?.chatId && (
              <form style={{ display: "flex", gap: 8, padding: 10 }} onSubmit={(e) => {
                e.preventDefault();
                const f = e.currentTarget.elements.namedItem("t") as HTMLInputElement;
                if (f.value.trim()) post({ chat: chatFor(sel), text: f.value.trim() });
                f.value = "";
              }}>
                <input name="t" placeholder="Type as this Hero…" style={{ flex: 1, border: "1px solid #ccc", borderRadius: 10, padding: "8px 12px" }} />
                <button className="btn teal" style={{ minHeight: 40 }}>Send</button>
              </form>
            )}
          </div>

          <div>
            <span className="lbl">SMS sent (console provider)</span>
            <div className="smslog">
              {sms.map((s, i) => <div key={i}><b>{s.phone}</b> · {tm(s.at)}<br />{s.message}</div>)}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
