import TelegramSignIn from "@/components/TelegramSignIn";
import { loginFor, loginWithTelegram } from "@/lib/admin-telegram";
import "../../admin/admin.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in — IslandHero admin", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

/** Opened from the bot. Looking at it signs nobody in (apps fetch links ahead of time): the button does. */
export default async function SignInPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const name = loginFor(token);
  return (
    <main className="ad-gate">
      <div className="card strong pane">
        <h1>IslandHero admin</h1>
        {name ? <TelegramSignIn token={token} name={name} /> : (
          <>
            <p className="muted">This sign-in link has been used or is too old.</p>
            <a className="btn teal" href={await loginWithTelegram()}>Get a new one in Telegram</a>
          </>
        )}
      </div>
    </main>
  );
}
