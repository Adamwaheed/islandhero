import { notFound } from "next/navigation";
import Chat from "@/components/Chat";
import { listMessages, requestByToken } from "@/lib/chat";
import { getHero } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chat with your Hero — IslandHero", robots: { index: false, follow: false } };

export default async function ChatPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = requestByToken(token);
  if (!r) notFound();
  const hero = r.hero_id ? getHero(r.hero_id) : undefined;
  return (
    <main className="band chatband">
      <Chat
        token={token}
        initial={{
          request: { code: r.code, text: r.text, area: r.area, category: r.category, status: r.status, createdAt: r.created_at },
          hero: hero ? { nickname: hero.nickname, area: hero.area } : null,
          messages: listMessages(r.id),
        }}
      />
      <p className="sos">Life in danger? Call <b>102 ambulance</b> · <b>118 fire</b> · <b>119 police</b> · <b>191 coast guard</b></p>
    </main>
  );
}
