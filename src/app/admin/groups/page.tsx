import AdminGroups from "@/components/admin/AdminGroups";

export const metadata = { title: "Group chat — IslandHero admin" };

export default async function GroupsPage({ searchParams }: { searchParams: Promise<{ area?: string | string[] }> }) {
  const { area } = await searchParams;
  return <AdminGroups start={typeof area === "string" ? area : ""} />;
}
