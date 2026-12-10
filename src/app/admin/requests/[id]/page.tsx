import AdminRequestView from "@/components/admin/AdminRequestView";

export const metadata = { title: "Request — IslandHero admin" };

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  return <AdminRequestView id={Number((await params).id)} />;
}
