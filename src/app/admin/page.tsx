import AdminBoard from "@/components/AdminBoard";
import { adminPhones, adminRequests } from "@/lib/admin";
import { sessionPhone } from "@/lib/session";
import { prettyPhone } from "@/lib/util";

export const dynamic = "force-dynamic";
export const metadata = { title: "Requests — IslandHero admin", robots: { index: false, follow: false } };

export default async function AdminPage() {
  const phone = await sessionPhone();
  if (!phone || !adminPhones().has(phone))
    return (
      <main className="band" style={{ minHeight: "70vh" }}>
        <div className="wrap card strong pane" style={{ maxWidth: 560 }}>
          <h2 style={{ fontSize: 26 }}>Admin board</h2>
          <p className="muted" style={{ margin: "10px 0 18px" }}>
            {phone
              ? `You are signed in as ${prettyPhone(phone)}, which is not an admin number.`
              : "Sign in with an admin phone number first. You will get the usual 6-digit SMS code."}
          </p>
          <a className="btn" href="/me">{phone ? "Use another number" : "Sign in"}</a>
        </div>
      </main>
    );
  return <AdminBoard initial={adminRequests()} me={prettyPhone(phone)} />;
}
