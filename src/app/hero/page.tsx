import type { Metadata } from "next";
import HeroNetwork from "@/components/HeroNetwork";
import JoinHero from "@/components/JoinHero";
import ShareButtons from "@/components/ShareButtons";
import { listAreaOptions } from "@/lib/db";
import { getDict } from "@/lib/i18n/server";
import { heroStats, networkData } from "@/lib/queries";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const t = await getDict();
  return { title: t.heroPage.metaTitle, description: t.heroPage.metaDesc };
}

const Icon = ({ d }: { d: string }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const KIND_ICONS = [
  "M5 17h14M7 17l1.5-5h7L17 17M7 21v-4M17 21v-4M9 9h6",
  "M3 4h2l2.5 11h10L20 8H7M10 20h.01M17 20h.01",
  "M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z",
  "M7 3h10l-1 18H8L7 3zM7 8h10",
  "M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6",
  "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z",
];

export default async function HeroPage() {
  const T = await getDict();
  const P = T.heroPage;
  const s = heroStats();
  const areas = listAreaOptions();
  const fmt = (n: number) => n.toLocaleString("en");
  return (
    <main className="hp">
      {/* 1. The banner: the live Hero network, full width, with the invitation on top */}
      <section className="hpb" aria-label={P.bannerLabel}>
        <div className="hpb-graph">
          <HeroNetwork initial={networkData()} variant="banner" />
        </div>
        <div className="wrap hpb-in">
          <p className="hpb-kicker">{P.kicker}</p>
          <h1>{P.h1}</h1>
          <p className="hpb-lead">
            {P.lead}
          </p>
          <div className="row">
            <a className="btn teal big hpb-cta" href="#join">
              {P.cta}
              <svg className="flip-rtl" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </a>
            <a className="btn big hpb-ghost" href="#how">{P.howBtn}</a>
          </div>
          <ul className="hpb-pills" aria-label={P.pillsLabel}>
            <li><b>{fmt(s.heroes)}</b> {P.heroes(s.heroes)}</li>
            <li><b>{fmt(s.places)}</b> {P.places(s.places)}</li>
            {s.helped > 0 && <li><b>{fmt(s.helped)}</b> {P.helped(s.helped)}</li>}
            <li><b className="hot">{fmt(Math.max(0, s.totalPlaces - s.places))}</b> {P.waiting}</li>
          </ul>
        </div>
        <p className="hpb-leg">{P.legend}</p>
      </section>

      {/* 2. What helping looks like */}
      <section className="band">
        <div className="wrap">
          <h2>{P.kindsH}</h2>
          <p className="muted hp-sub">{P.kindsP}</p>
          <div className="hp-kinds">
            {P.kinds.map(([title, body], i) => (
              <div key={title} className="hp-kind">
                <span className="ic"><Icon d={KIND_ICONS[i]} /></span>
                <b>{title}</b>
                <span className="muted">{body}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Why it's easy */}
      <section className="band alt">
        <div className="wrap hp-easy">
          <div>
            <h2>{P.easyH}</h2>
            <p className="muted hp-sub">{P.easyP}</p>
          </div>
          <ul>
            {P.easy.map(([title, body]) => (
              <li key={title}><b>{title}</b><span className="muted">{body}</span></li>
            ))}
          </ul>
        </div>
      </section>

      {/* 4. How it works */}
      <section className="band" id="how">
        <div className="wrap">
          <h2 style={{ marginBottom: 24 }}>{P.howH}</h2>
          <ol className="hp-steps">
            {P.how.map(([title, body]) => (
              <li key={title}><b>{title}</b><span className="muted">{body}</span></li>
            ))}
          </ol>
        </div>
      </section>

      {/* 6. Join */}
      <section className="band" id="join">
        <div className="wrap join">
          <div>
            <h2>{P.joinH}</h2>
            <p className="muted" style={{ fontSize: 18 }}>
              {P.joinP}
            </p>
            <p className="hp-note">
              {P.note}
            </p>
          </div>
          <JoinHero areas={areas} />
        </div>
      </section>

      {/* Invite others */}
      <section className="band" id="share" aria-label={T.share.h}>
        <div className="wrap"><div className="card pane share-card"><ShareButtons /></div></div>
      </section>

      {/* 7. Questions */}
      <section className="band alt">
        <div className="wrap hp-faq">
          <h2 style={{ marginBottom: 18 }}>{P.faqH}</h2>
          {P.faq.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p className="muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 8. Last nudge */}
      <section className="band hp-end">
        <div className="wrap" style={{ textAlign: "center" }}>
          <h2>{P.endH}</h2>
          <p className="hp-lead" style={{ margin: "12px auto 24px" }}>{P.endP}</p>
          <a className="btn big hp-end-btn" href="#join">{P.cta}</a>
        </div>
      </section>
    </main>
  );
}
