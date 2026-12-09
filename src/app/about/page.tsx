import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About — IslandHero",
  description: "IslandHero is a free, open-source volunteer network for urgent help between neighbours in the Maldives.",
};

export default function AboutPage() {
  const email = process.env.CONTACT_EMAIL;
  return (
    <main className="band">
      <article className="wrap prose">
        <h1>About IslandHero</h1>
        <p className="lead">
          IslandHero connects people who need urgent help with volunteer neighbours, called Heroes, on the same island or resort.
        </p>

        <h2>How it works</h2>
        <p>
          You write what you need and confirm your phone with a code. Heroes get the request on Telegram. The first Hero who accepts gets your number and calls you.
          Read more on the <a href="/hero">Become a Hero</a> page.
        </p>

        <h2>Who runs it</h2>
        <p>
          IslandHero is a volunteer project. It is free for everyone, and the code is open source under the MIT licence on{" "}
          <a href="https://github.com/Adamwaheed/islandhero">GitHub</a>, where anyone can suggest improvements.
        </p>

        <h2>What Heroes are, and aren&apos;t</h2>
        <p>
          Heroes are neighbours, not trained responders, and they help only when they can. IslandHero doesn&apos;t replace the police, ambulance, fire or coast guard.
          In a life-threatening situation, call 102 ambulance, 118 fire, 119 police or 191 coast guard first.
        </p>

        <h2>Contact</h2>
        <p>
          {email ? <>Email <a href={`mailto:${email}`}>{email}</a>.</> : <>Reach the team through the <a href="https://github.com/Adamwaheed/islandhero">project page</a>.</>}{" "}
          See also how we handle your data on the <a href="/privacy">Privacy</a> page.
        </p>
      </article>
    </main>
  );
}
