import type { Metadata } from "next";
import { TERMS_UPDATED } from "@/lib/terms";

export const metadata: Metadata = {
  title: "Privacy Policy — IslandHero",
  description: "What IslandHero collects, who can see it, and how to have it removed.",
};

export default function PrivacyPage() {
  const email = process.env.CONTACT_EMAIL;
  return (
    <main className="band">
      <article className="wrap prose" lang="en" dir="ltr">
        <h1>Privacy Policy</h1>
        <p className="muted small">Last updated {TERMS_UPDATED}</p>
        <p className="lead">
          IslandHero keeps only what it needs to connect people. Your phone number is never shown on the public site.
        </p>

        <h2>When you ask for help</h2>
        <ul>
          <li><b>Shown to everyone on the site:</b> what you wrote, your island or area, the type of help, how soon you need it, the request&apos;s status, and how it was resolved.</li>
          <li><b>Sent to Heroes on your island, on Telegram:</b> the same details, and who is with you if you chose it, without your phone number or house. During a red weather warning, or if you ask for someone to talk to, they may go to Heroes who help by phone from anywhere.</li>
          <li><b>Sent only to the Hero who accepts:</b> your phone number, and your house or landmark if you gave one. You can then chat with them through a private link we text you; those messages are stored.</li>
          <li><b>Seen by your island council:</b> councils we have approved see requests on their islands, with your phone number, house or landmark and who is with you, so they can find help. They are also alerted when no Hero accepts in time.</li>
          <li><b>Seen by the IslandHero team:</b> your request, phone number, house or landmark and chat, so they can find help, follow up and stop misuse. They may also text you important updates.</li>
        </ul>
        <p>Because your words are public, don&apos;t write your phone number, full address or private medical details in the request box.</p>

        <h2>When you join as a Hero</h2>
        <ul>
          <li><b>Shown to everyone:</b> your nickname and your island or area, and your role (such as nurse), if you chose one, with a request you accept.</li>
          <li><b>Shared with a person you help:</b> your nickname and area, when you accept their request.</li>
          <li><b>Seen by island councils we have approved:</b> your nickname, island, how you help, your role and languages. Never your phone number.</li>
          <li><b>Kept by IslandHero:</b> your phone number, your Telegram chat (so the bot can alert you), messages with the team, and when you agreed to the Terms of Use.</li>
          <li><b>Seen by the IslandHero team:</b> your details and messages, so they can coordinate help and keep the platform safe.</li>
        </ul>

        <h2>Other things we keep</h2>
        <ul>
          <li><b>SMS codes:</b> a scrambled copy of each code, the phone number and the network address it was asked from, to stop people sending floods of codes.</li>
          <li><b>Sign-in cookie:</b> after you enter a code, your browser stays signed in. We keep only a scrambled copy.</li>
          <li><b>Language cookie:</b> if you choose a language, your browser remembers it.</li>
          <li><b>Council accounts:</b> a council&apos;s name, email and contact numbers, and its coordinators&apos; names and phone numbers. Contact numbers a council adds are shown to people asking for help on its islands.</li>
          <li><b>Who is online:</b> the team can see how many people have the site open right now. This is kept in memory only and not stored.</li>
        </ul>

        <h2>Services that handle your data</h2>
        <ul>
          <li><b>MessageOwl</b> sends SMS codes and updates.</li>
          <li><b>Telegram</b> carries alerts and messages to Heroes and the team.</li>
          <li><b>Anthropic (Claude)</b>, when switched on, reads the text of a request to sort it into a type of help. It doesn&apos;t get your phone number.</li>
        </ul>
        <p>We don&apos;t sell your information or use it for advertising.</p>

        <h2>Removing your data</h2>
        <p>
          Heroes can stop alerts at any time by blocking or stopping the Telegram bot. To have your requests, Hero profile or
          phone number removed, {email ? <>email <a href={`mailto:${email}`}>{email}</a></> : <>contact the IslandHero team</>}.
          Please don&apos;t post your phone number publicly to ask.
        </p>

        <h2>Not an emergency service</h2>
        <p>
          In a life-threatening situation, call 102 (ambulance), 118 (fire), 119 (police) or 191 (coast guard) first. See also
          our <a href="/terms">Terms of Use</a>.
        </p>
      </article>
    </main>
  );
}
