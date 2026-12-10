import AdminBoard from "@/components/admin/AdminBoard";

export const metadata = { title: "Board — IslandHero admin" };

// Holds no data itself: the layout loads the requests, and only for an admin.
export default function BoardPage() {
  return <AdminBoard />;
}
