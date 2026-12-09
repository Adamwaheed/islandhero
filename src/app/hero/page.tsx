import type { Metadata } from "next";
import HeroNetwork from "@/components/HeroNetwork";
import JoinHero from "@/components/JoinHero";
import { listAreaOptions } from "@/lib/db";
import { heroStats, networkData, waitingPlaces } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Become an Island Hero — IslandHero",
  description: "Help a neighbour when they need it most. Get requests on Telegram, help only when you can. Join in a minute.",
};

const Icon = ({ d }: { d: string }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const KINDS = [
  { t: "A ride to the clinic", d: "Take someone who can't walk far to the health centre or the jetty.", i: "M5 17h14M7 17l1.5-5h7L17 17M7 21v-4M17 21v-4M9 9h6" },
  { t: "Groceries and medicine", d: "Pick up shopping or a prescription for an elderly neighbour living alone.", i: "M3 4h2l2.5 11h10L20 8H7M10 20h.01M17 20h.01" },
  { t: "After the rain", d: "Help move furniture, bail water or block a door when a house floods.", i: "M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z" },
  { t: "Drinking water and food", d: "Bring water or a meal to a family that's cut off or unwell.", i: "M7 3h10l-1 18H8L7 3zM7 8h10" },
  { t: "A hand at home", d: "Carry a gas cylinder upstairs, fix a door that won't lock, sit with someone.", i: "M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6" },
  { t: "Finding the right help", d: "Make a call, show the way, or stay until the ambulance arrives.", i: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" },
];

const EASY = [
  { t: "No new app", d: "Alerts come on Telegram, which you already have. Two buttons: I can help, or Not possible." },
  { t: "Help only when you can", d: "Busy, asleep or off-island? Tap Not possible, or simply ignore it. Nobody keeps score." },
  { t: "Your number stays private", d: "Others see only your nickname and island. A person gets your name only after you accept them." },
  { t: "Near you first", d: "You choose your island or resort, so the requests that matter are from your own community." },
];

const FAQ = [
  { q: "Do I need training or experience?", a: "No. Most requests are everyday help — a ride, a delivery, a pair of hands. If something needs a professional, the right thing to do is call 102, 118 or 119 and stay with the person." },
  { q: "What if I can't help with a request?", a: "Tap Not possible or ignore it. The request goes to every Hero, and the first one who can, takes it. There's no penalty and no minimum." },
  { q: "Who sees my phone number?", a: "Nobody on the website. When you accept a request you get the person's number in Telegram and you call them. Only your nickname and island are shown to others." },
  { q: "How much time does it take?", a: "Joining takes about a minute. Each alert takes seconds to answer. How often you help is entirely up to you." },
  { q: "Does it cost anything?", a: "No. IslandHero is free for Heroes and for the people asking for help, and it's open source." },
  { q: "Can I stop being a Hero?", a: "Yes, any time. Block or stop the Telegram bot and you won't get alerts any more." },
];

export default function HeroPage() {
  const s = heroStats();
  const areas = listAreaOptions();
  const fmt = (n: number) => n.toLocaleString("en");
  return (
    <main className="hp">
      {/* 1. The banner: the live Hero network, full width, with the invitation on top */}
      <section className="hpb" aria-label="Every Hero on IslandHero, grouped by island">
        <div className="hpb-graph">
          <HeroNetwork initial={networkData()} variant="banner" waiting={waitingPlaces(4)} />
        </div>
        <div className="wrap hpb-in">
          <p className="hpb-kicker">Island Heroes · live network</p>
          <h1>Every dot is a neighbour ready to help.</h1>
          <p className="hpb-lead">
            When someone on your island needs a hand, Heroes get it on Telegram. Join in a minute and add your dot to the map.
          </p>
          <div className="row">
            <a className="btn teal big hpb-cta" href="#join">
              Become a Hero
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </a>
            <a className="btn big hpb-ghost" href="#how">How it works</a>
          </div>
          <ul className="hpb-pills" aria-label="IslandHero in numbers, live">
            <li><b>{fmt(s.heroes)}</b> {s.heroes === 1 ? "Hero" : "Heroes"}</li>
            <li><b>{fmt(s.places)}</b> {s.places === 1 ? "island or resort" : "islands and resorts"}</li>
            {s.helped > 0 && <li><b>{fmt(s.helped)}</b> {s.helped === 1 ? "request" : "requests"} completed</li>}
            <li><b className="hot">{fmt(Math.max(0, s.totalPlaces - s.places))}</b> places waiting for a first Hero</li>
          </ul>
        </div>
        <div className="hpb-leg" aria-hidden="true">
          <span><i className="d-hero" />Hero</span>
          <span><i className="d-alert" />Alerted just now</span>
          <span><i className="d-wait" />Waiting for its first Hero</span>
        </div>
      </section>

      {/* 2. What helping looks like */}
      <section className="band">
        <div className="wrap">
          <h2>What helping looks like</h2>
          <p className="muted hp-sub">Small things, at the right moment. These are the kinds of requests neighbours send.</p>
          <div className="hp-kinds">
            {KINDS.map((k) => (
              <div key={k.t} className="hp-kind">
                <span className="ic"><Icon d={k.i} /></span>
                <b>{k.t}</b>
                <span className="muted">{k.d}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Why it's easy */}
      <section className="band alt">
        <div className="wrap hp-easy">
          <div>
            <h2>Made to fit around your life</h2>
            <p className="muted hp-sub">Being a Hero isn't a shift or a duty roster. It's saying yes when you're free.</p>
          </div>
          <ul>
            {EASY.map((e) => (
              <li key={e.t}><b>{e.t}</b><span className="muted">{e.d}</span></li>
            ))}
          </ul>
        </div>
      </section>

      {/* 4. How it works */}
      <section className="band" id="how">
        <div className="wrap">
          <h2 style={{ marginBottom: 24 }}>How it works</h2>
          <ol className="hp-steps">
            <li><b>Join</b><span className="muted">Pick your island, choose a nickname, verify your phone with a code.</span></li>
            <li><b>Scan once</b><span className="muted">Scan the QR code and tap Start. That links you to the IslandHero bot on Telegram.</span></li>
            <li><b>Get an alert</b><span className="muted">When someone asks for help you see what they need and where. Tap I can help or Not possible.</span></li>
            <li><b>Call and help</b><span className="muted">The first Hero to accept gets the person's number. Call, help, then tap Mark as done.</span></li>
          </ol>
        </div>
      </section>

      {/* 6. Join */}
      <section className="band" id="join">
        <div className="wrap join">
          <div>
            <h2>Be the neighbour someone is hoping for.</h2>
            <p className="muted" style={{ fontSize: 18 }}>
              Your island, a nickname and a 6-digit code. Then one scan, and you're a Hero.
            </p>
            <p className="hp-note">
              Heroes are neighbours, not emergency services. If a life is in danger, call <b>102</b> (ambulance),
              <b> 118</b> (fire) or <b>119</b> (police) first.
            </p>
          </div>
          <JoinHero areas={areas} />
        </div>
      </section>

      {/* 7. Questions */}
      <section className="band alt">
        <div className="wrap hp-faq">
          <h2 style={{ marginBottom: 18 }}>Questions people ask</h2>
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p className="muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 8. Last nudge */}
      <section className="band hp-end">
        <div className="wrap" style={{ textAlign: "center" }}>
          <h2>Someone on your island will need a hand this week.</h2>
          <p className="hp-lead" style={{ margin: "12px auto 24px" }}>Be the one who answers.</p>
          <a className="btn big hp-end-btn" href="#join">Become a Hero</a>
        </div>
      </section>
    </main>
  );
}
