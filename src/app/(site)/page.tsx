import AskForm from "@/components/AskForm";
import RecentRequests from "@/components/RecentRequests";
import ShareButtons from "@/components/ShareButtons";
import WideNetwork from "@/components/WideNetwork";
import { listAreaOptions } from "@/lib/db";
import { heroStats, networkData, publicFeed } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Made for a phone in an emergency: the whole request form fits the first screen. */
export default function Home() {
  const stats = heroStats();
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return (
    <main>
      <div className="hm" id="ask">
        <div className="hm-l">
          <AskForm areas={listAreaOptions()} />
          <p className="sos">Life in danger? Call <a href="tel:102">102 ambulance</a> · <a href="tel:118">118 fire</a> · <a href="tel:119">119 police</a> · <a href="tel:191">191 coast guard</a></p>
        </div>
        <div className="hm-r">
          <a className="hm-join" href="/hero">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></svg>
            <span><b>I want to help</b>{stats.heroes > 0 ? <span>Join {n(stats.heroes, "Hero", "Heroes")} in {n(stats.places, "place", "places")}</span> : <span>Become the first Hero</span>}</span>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </a>
          <section aria-labelledby="next-h">
            <h2 id="next-h">What happens next</h2>
            <ol className="hm-st">
              <li>You enter the code we text you</li>
              <li>Heroes on your island get an alert</li>
              <li>One accepts, and calls you</li>
            </ol>
          </section>
          <RecentRequests initial={publicFeed()} />
          <ShareButtons />
        </div>
      </div>
      <WideNetwork initial={networkData()} />
    </main>
  );
}
