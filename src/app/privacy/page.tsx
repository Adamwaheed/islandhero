import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy — IslandHero",
  description: "What IslandHero collects, who can see it, and how to have it removed.",
};

export default function PrivacyPage() {
  const email = process.env.CONTACT_EMAIL;
  return (
    <main className="band">
      <article className="wrap prose">
        <h1>Privacy</h1>
        <p className="lead">
          IslandHero keeps as little as it can. Your phone number is never shown on the site. Only the Hero who accepts your request gets it.
        </p>

        <h2>When you ask for help</h2>
        <ul>
          <li><b>Shown to everyone on the site:</b> what you wrote, your island or area, the type of help, and the request status.</li>
          <li><b>Sent to Heroes on Telegram:</b> the same details, without your phone number.</li>
          <li><b>Sent only to the Hero who accepts:</b> your phone number, inside Telegram.</li>
          <li><b>Kept by IslandHero:</b> your phone number, so we can send you SMS updates and show your requests on <a href="/me">My requests</a>.</li>
        </ul>
        <p>Because your words are public, don&apos;t write your phone number, full address or private medical details in the request box.</p>

        <h2>When you join as a Hero</h2>
        <ul>
          <li><b>Shown to everyone:</b> your nickname and your island or area.</li>
          <li><b>Shared with a requester:</b> your nickname and area, by SMS, when you accept their request.</li>
          <li><b>Kept by IslandHero:</b> your phone number and your Telegram chat, so the bot can send you alerts.</li>
        </ul>

        <h2>Other things we keep</h2>
        <ul>
          <li><b>SMS codes:</b> a scrambled copy of each code, the phone number and the network address it was asked from. This stops people sending floods of codes.</li>
          <li><b>Sign-in cookie:</b> after you enter a code, your browser stays signed in. We keep only a scrambled copy of the cookie.</li>
        </ul>

        <h2>Services that handle your data</h2>
        <ul>
          <li><b>MessageOwl</b> sends the SMS codes and updates.</li>
          <li><b>Telegram</b> carries the alerts to Heroes.</li>
          <li><b>Anthropic (Claude)</b>, when it is switched on, reads the text of a request to sort it into a type of help. It does not get your phone number.</li>
        </ul>

        <h2>Removing your data</h2>
        <p>
          Heroes can stop alerts at any time by blocking or stopping the Telegram bot. To have your requests, your Hero profile or your phone number removed,
          {email ? <> email <a href={`mailto:${email}`}>{email}</a>.</> : <> contact the team through the <a href="https://github.com/Adamwaheed/islandhero">project page</a>. Please don&apos;t post your phone number there.</>}
        </p>

        <h2>Not an emergency service</h2>
        <p>Heroes are neighbours who volunteer. In a life-threatening situation, call 102 ambulance, 118 fire, 119 police or 191 coast guard first.</p>
      </article>
    </main>
  );
}
