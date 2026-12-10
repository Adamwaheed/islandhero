import AskForm from "@/components/AskForm";
import RecentRequests from "@/components/RecentRequests";
import ShareButtons from "@/components/ShareButtons";
import WideNetwork from "@/components/WideNetwork";
import { isRed } from "@/lib/bot";
import { getDict } from "@/lib/i18n/server";
import { listAreaOptions } from "@/lib/db";
import { heroStats, networkData, publicFeed } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Made for a phone in an emergency: the whole request form fits the first screen. */
export default async function Home() {
  const t = await getDict();
  const stats = heroStats();
  return (
    <main>
      <div className="hm" id="ask">
        <div className="hm-l">
          <AskForm areas={listAreaOptions()} red={isRed()} />
          <p className="sos">{t.sos.short} <a href="tel:102">{t.sos.ambulance}</a> · <a href="tel:118">{t.sos.fire}</a> · <a href="tel:119">{t.sos.police}</a> · <a href="tel:191">{t.sos.coast}</a></p>
        </div>
        <div className="hm-r">
          <a className="hm-join" href="/hero">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></svg>
            <span><b>{t.x.wantHelp}</b><span>{stats.heroes > 0 ? t.x.joinN(stats.heroes, stats.places) : t.x.firstHero}</span></span>
            <svg className="flip-rtl" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </a>
          <section aria-labelledby="next-h">
            <h2 id="next-h">{t.x.nextH}</h2>
            <ol className="hm-st">
              {t.x.next.map((s) => <li key={s}>{s}</li>)}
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
