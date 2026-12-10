import Feed from "@/components/Feed";
import { getDict } from "@/lib/i18n/server";
import { publicFeed } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Requests — IslandHero" };

export default async function RequestsPage() {
  const t = await getDict();
  return (
    <main className="band alt" style={{ minHeight: "70vh" }}>
      <div className="wrap">
        <h1 style={{ fontSize: "clamp(28px, 4vw, 38px)", letterSpacing: "-0.5px" }}>{t.home.liveH}</h1>
        <p className="muted" style={{ margin: "8px 0 24px" }}>{t.home.liveP}</p>
        <Feed initial={publicFeed()} />
      </div>
    </main>
  );
}
