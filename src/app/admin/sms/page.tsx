import { redirect } from "next/navigation";
import AdminSms from "@/components/admin/AdminSms";
import { adminPhone, isSuper } from "@/lib/admin";

export const metadata = { title: "SMS — IslandHero admin" };

export default async function SmsPage() {
  const phone = await adminPhone();
  if (!phone || !isSuper(phone)) redirect("/admin");
  return <AdminSms />;
}
