import type { Metadata } from "next";
import MyRequests from "@/components/MyRequests";
import { getDict } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getDict()).mine.h} — IslandHero` };
}

export default async function MePage() {
  const t = await getDict();
  return (
    <main className="band" style={{ minHeight: "70vh" }}>
      <div className="wrap">
        <h2 style={{ marginBottom: 18 }}>{t.mine.h}</h2>
        <MyRequests />
      </div>
    </main>
  );
}
