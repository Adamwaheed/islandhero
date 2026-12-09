import MyRequests from "@/components/MyRequests";

export const dynamic = "force-dynamic";
export const metadata = { title: "My requests — IslandHero" };

export default function MePage() {
  return (
    <main className="band" style={{ minHeight: "70vh" }}>
      <div className="wrap">
        <h2 style={{ marginBottom: 18 }}>My requests</h2>
        <MyRequests />
      </div>
    </main>
  );
}
