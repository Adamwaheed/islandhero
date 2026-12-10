import type { Metadata } from "next";
import CouncilApp from "@/components/CouncilApp";
import { listAreaOptions } from "@/lib/db";
import { getDict } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = (await getDict()).council;
  return { title: t.metaTitle, description: t.lead };
}

export default async function CouncilPage() {
  const t = (await getDict()).council;
  return (
    <main className="band askb">
      <div className="wrap">
        <header className="safe-h">
          <h1>{t.h1}</h1>
          <p className="muted">{t.lead}</p>
        </header>
        <CouncilApp areas={listAreaOptions()} />
      </div>
    </main>
  );
}
