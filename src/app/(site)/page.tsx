import AskForm from "@/components/AskForm";
import Feed from "@/components/Feed";
import HeroNetwork from "@/components/HeroNetwork";
import HomeChoice from "@/components/HomeChoice";
import JoinHero from "@/components/JoinHero";
import { listAreaOptions } from "@/lib/db";
import { listPublicRequests, networkData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default function Home() {
  const areas = listAreaOptions();
  return (
    <main>
      {/* 1. Ask for help — always the first thing on the screen */}
      <section className="band askb" id="ask">
        <div className="askw">
          <h1>Help is one neighbour away.</h1>
          <p className="muted">Ask for help, or join the Heroes who answer. It takes a minute either way.</p>
          <HomeChoice />
          <div id="ask-form" className="askf">
            <h2>Need help? Tell us.</h2>
            <p className="muted">Write what you need. Verified Heroes on your island get it in seconds, and one of them will call you.</p>
            <AskForm areas={areas} />
          </div>
          <p className="sos">
            Life in danger? Call emergency services first: <b>102 ambulance</b> · <b>118 fire</b> · <b>119 police</b> · <b>191 coast guard</b>
          </p>
        </div>
      </section>

      {/* 2. The Hero network */}
      <section className="band" id="network">
        <div className="wrap netb">
          <div>
            <h2>Heroes, connected</h2>
            <p className="muted" style={{ fontSize: 18 }}>
              Every dot is a Hero. Each location forms its own cluster around its name. Drag the dots to play with them; when someone asks for help, they light up.
            </p>
          </div>
          <HeroNetwork initial={networkData()} />
        </div>
      </section>

      {/* 3. Live requests */}
      <section className="band alt" id="requests">
        <div className="wrap">
          <div className="sec-h">
            <div>
              <h2>Live requests</h2>
              <p className="muted" style={{ margin: "6px 0 0" }}>Phone numbers stay hidden. Only the Hero who accepts gets them.</p>
            </div>
          </div>
          <Feed initial={listPublicRequests(30)} />
        </div>
      </section>

      {/* 4. Join as a Hero */}
      <section className="band" id="join">
        <div className="wrap join">
          <div>
            <h2>Join as a Hero</h2>
            <p className="muted" style={{ fontSize: 18 }}>
              Be the neighbour someone is hoping for. Pick your location, choose a nickname, verify your phone with a code, then one scan to get alerts on Telegram.
            </p>
            <p><a className="btn ghost" href="/hero">Why become a Hero?</a></p>
            <ul className="why">
              <li><span className="ic">1</span><span><b>Alerts on Telegram</b><span className="muted">No app to install. The bot sends you each request with two buttons.</span></span></li>
              <li><span className="ic">2</span><span><b>Help only when you can</b><span className="muted">Tap “Not possible” and nobody minds. The first Hero to accept takes it.</span></span></li>
              <li><span className="ic">3</span><span><b>Contact after you accept</b><span className="muted">You get the person&apos;s number and details, then mark it done from the chat.</span></span></li>
            </ul>
          </div>
          <JoinHero areas={areas} />
        </div>
      </section>

      <section className="band alt" id="how">
        <div className="wrap">
          <h2 style={{ marginBottom: 24 }}>How it works</h2>
          <div className="how">
            <div><b>Write or say your need</b><span className="muted">One box, your location and your phone.</span></div>
            <div><b>Verify by code</b><span className="muted">A 6-digit SMS code stops fake posts.</span></div>
            <div><b>Heroes get alerted</b><span className="muted">Every subscribed Hero sees it on Telegram and taps accept or not possible.</span></div>
            <div><b>One Hero calls you</b><span className="muted">Everyone is told who took it. The Hero marks it done when finished.</span></div>
          </div>
        </div>
      </section>
    </main>
  );
}
