import AdminHeroView from "@/components/admin/AdminHeroView";

export const metadata = { title: "Hero — IslandHero admin" };

export default async function HeroPage({ params }: { params: Promise<{ id: string }> }) {
  return <AdminHeroView id={Number((await params).id)} />;
}
