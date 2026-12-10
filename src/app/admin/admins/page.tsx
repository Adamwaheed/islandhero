import { redirect } from "next/navigation";
import AdminTeam from "@/components/admin/AdminTeam";
import { adminPhone, isSuper } from "@/lib/admin";

export const metadata = { title: "Admins — IslandHero admin" };

export default async function AdminsPage() {
  const phone = await adminPhone();
  if (!phone || !isSuper(phone)) redirect("/admin");
  return <AdminTeam me={phone} />;
}
