import { redirect } from "next/navigation";
import AdminCouncils from "@/components/admin/AdminCouncils";
import { adminPhone, isSuper } from "@/lib/admin";

export const metadata = { title: "Councils — IslandHero admin" };

export default async function Page() {
  const phone = await adminPhone();
  if (!phone || !isSuper(phone)) redirect("/admin");
  return <AdminCouncils />;
}
