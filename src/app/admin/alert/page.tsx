import { redirect } from "next/navigation";
import AdminAlert from "@/components/admin/AdminAlert";
import { adminPhone, isSuper } from "@/lib/admin";

export const metadata = { title: "Weather alert — IslandHero admin" };

export default async function Page() {
  const phone = await adminPhone();
  if (!phone || !isSuper(phone)) redirect("/admin");
  return <AdminAlert />;
}
