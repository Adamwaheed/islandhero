import { notFound } from "next/navigation";
import Chat from "@/components/Chat";
import { chatData, requestByToken } from "@/lib/chat";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your chat — IslandHero", robots: { index: false, follow: false } };

export default async function ChatPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = requestByToken(token);
  if (!r) notFound();
  return (
    <main className="band chatband">
      <Chat
        token={token}
        initial={chatData(r)}
      />
      <p className="sos">Life in danger? Call <b>102 ambulance</b> · <b>118 fire</b> · <b>119 police</b> · <b>191 coast guard</b></p>
    </main>
  );
}
