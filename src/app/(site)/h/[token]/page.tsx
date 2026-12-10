import { notFound } from "next/navigation";
import HeroAlert from "@/components/HeroAlert";
import { alertByToken, alertState } from "@/lib/dispatch";

export const dynamic = "force-dynamic";
export const metadata = { title: "Help request — IslandHero", robots: { index: false, follow: false } };

/** A Hero opens this from the "See details" button in Telegram. */
export default async function HeroAlertPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const a = alertByToken(token);
  if (!a) notFound();
  return (
    <main className="band" style={{ minHeight: "70vh" }}>
      <div className="wrap card strong pane" style={{ maxWidth: 560 }}>
        <HeroAlert token={token} initial={alertState(a)} />
      </div>
    </main>
  );
}
