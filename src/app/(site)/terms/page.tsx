import type { Metadata } from "next";
import { TERMS_UPDATED } from "@/lib/terms";

export const metadata: Metadata = {
  title: "Terms of Use — IslandHero",
  description: "IslandHero only connects people who need help with volunteer neighbours. What that means for everyone who uses it.",
};

const contact = () => process.env.CONTACT_EMAIL;

export default function TermsPage() {
  const email = contact();
  return (
    <main className="band">
      <article className="wrap prose" lang="en" dir="ltr">
        <h1>Terms of Use</h1>
        <p className="muted small">Last updated {TERMS_UPDATED}</p>
        <p className="lead">
          IslandHero is a free, volunteer-run platform. Its only role is to connect people who need help with neighbours who
          offer to help, called Heroes. IslandHero does not provide help itself, and it is not responsible for what people
          agree, arrange or do between themselves.
        </p>

        <h2>1. Not an emergency service</h2>
        <p>
          If a life is in danger, call <b>102</b> (ambulance), <b>118</b> (fire), <b>119</b> (police) or <b>191</b> (coast guard)
          first. IslandHero can&apos;t promise that anyone will answer a request, or how quickly.
        </p>

        <h2>2. What IslandHero does, and doesn&apos;t do</h2>
        <ul>
          <li>We pass a request for help to Heroes, and pass contact details between a person and the Hero who accepts.</li>
          <li>We check that a phone number is real with an SMS code. We don&apos;t check anyone&apos;s identity, background, skills or qualifications.</li>
          <li>We don&apos;t employ, train, supervise, pay or insure Heroes, and Heroes don&apos;t act for IslandHero.</li>
          <li>We don&apos;t guarantee the accuracy of anything people write, or the outcome of any help given.</li>
          <li>Any arrangement is made directly between the people involved, who are each responsible for their own actions, decisions and safety.</li>
        </ul>

        <h2>3. If you ask for help</h2>
        <ul>
          <li>Describe your need truthfully. False or prank requests take help away from people who need it.</li>
          <li>Use your own judgement about any help offered, and about who you let into your home.</li>
          <li>What you write is shown publicly on the site, so leave out your phone number, full address and private details.</li>
        </ul>

        <h2>4. If you join as a Hero</h2>
        <ul>
          <li>You are a volunteer. You choose which requests to accept, and you can stop at any time.</li>
          <li>Only help when it is safe for you. Never put yourself or others at risk, and call the emergency services when a situation needs professionals.</li>
          <li>Don&apos;t ask for or accept money or rewards for help arranged through IslandHero.</li>
          <li>Use a person&apos;s phone number and details only to help with their request, and don&apos;t share them.</li>
          <li>Stay within what you are able and, where it applies, qualified to do. You are responsible for your own actions.</li>
        </ul>

        <h2>5. Using IslandHero fairly</h2>
        <p>
          Don&apos;t post false requests, harass or threaten anyone, collect people&apos;s details, send spam, or use IslandHero
          for anything illegal. The IslandHero team may hide or remove requests, pause or remove Heroes, and block numbers
          to keep the platform safe.
        </p>

        <h2>6. No guarantees</h2>
        <p>
          IslandHero is provided free and &quot;as is&quot;. SMS and Telegram messages can be delayed or fail, and the site
          may be unavailable at times. As far as the law of the Maldives allows, IslandHero and the volunteers who run it are
          not liable for any loss, damage or injury arising from using the platform or from any arrangement between users.
        </p>

        <h2>7. Changes and contact</h2>
        <p>
          We may update these terms; the date above shows the latest version. How we handle your information is explained in
          the <a href="/privacy">Privacy Policy</a>.{" "}
          {email ? <>Questions: <a href={`mailto:${email}`}>{email}</a>.</> : <>Questions: contact the IslandHero team.</>}
        </p>
      </article>
    </main>
  );
}
