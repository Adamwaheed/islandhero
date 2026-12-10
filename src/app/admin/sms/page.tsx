import { redirect } from "next/navigation";
import AdminSms from "@/components/admin/AdminSms";
import { adminPhone, isOwner } from "@/lib/admin";

export const metadata = { title: "SMS — IslandHero admin" };

export default async function SmsPage() {
  const phone = await adminPhone();
  if (!phone || !isOwner(phone)) redirect("/admin");
  return <AdminSms />;
}
