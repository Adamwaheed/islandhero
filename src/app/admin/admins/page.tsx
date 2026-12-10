import { redirect } from "next/navigation";
import AdminTeam from "@/components/admin/AdminTeam";
import { adminPhone, isOwner } from "@/lib/admin";
import { prettyPhone } from "@/lib/util";

export const metadata = { title: "Admins — IslandHero admin" };

export default async function AdminsPage() {
  const phone = await adminPhone();
  if (!phone || !isOwner(phone)) redirect("/admin");
  return <AdminTeam me={prettyPhone(phone)} />;
}
