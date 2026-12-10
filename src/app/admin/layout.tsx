import AdminShell from "@/components/admin/AdminShell";
import { adminPhone, adminRequests, isSuper } from "@/lib/admin";
import { councilsPending } from "@/lib/council";
import { groupsUnread } from "@/lib/groups";
import { heroesUnread } from "@/lib/hero-chat";
import { adminName } from "@/lib/admin-name";
import { loginWithTelegram } from "@/lib/admin-telegram";
import { sessionPhone } from "@/lib/session";
import { prettyPhone } from "@/lib/util";
import "./admin.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "IslandHero admin", robots: { index: false, follow: false } };

/** The admin area's own frame. Pages below must still check access themselves: a layout doesn't protect them. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await adminPhone();
  if (!admin) {
    const phone = await sessionPhone();
    return (
      <main className="ad-gate" lang="en" dir="ltr">
        <div className="card strong pane">
          <h1>IslandHero admin</h1>
          <p className="muted">
            {phone
              ? `You are signed in as ${prettyPhone(phone)}, which is not an admin number.`
              : "Sign in with an admin phone number first. You will get the usual 6-digit SMS code."}
          </p>
          <a className="btn" href="/me">{phone ? "Use another number" : "Sign in"}</a>
          <a className="btn teal" href={await loginWithTelegram()}>Sign in with Telegram</a>
          <p className="muted small">Telegram sign-in is for admins who have connected it, such as those living abroad.</p>
          <a className="ad-link" href="/">Back to IslandHero</a>
        </div>
      </main>
    );
  }
  return <AdminShell initial={adminRequests()} unread={heroesUnread()} groupUnread={groupsUnread()} councils={councilsPending()} me={adminName(admin)} owner={isSuper(admin)}>{children}</AdminShell>;
}
