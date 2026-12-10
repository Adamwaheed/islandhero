import Feed from "@/components/Feed";
import { publicFeed } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Requests — IslandHero" };

export default function RequestsPage() {
  return (
    <main className="band alt" style={{ minHeight: "70vh" }}>
      <div className="wrap">
        <h1 style={{ fontSize: "clamp(28px, 4vw, 38px)", letterSpacing: "-0.5px" }}>Live requests</h1>
        <p className="muted" style={{ margin: "8px 0 24px" }}>Phone numbers stay hidden. Only the Hero who accepts gets them.</p>
        <Feed initial={publicFeed()} />
      </div>
    </main>
  );
}
