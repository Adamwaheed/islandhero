import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDict();
  return { title: t.about.metaTitle, description: t.about.lead };
}

export default async function AboutPage() {
  const t = (await getDict()).about;
  const email = process.env.CONTACT_EMAIL;
  return (
    <main className="band">
      <article className="wrap prose">
        <h1>{t.h}</h1>
        <p className="lead">{t.lead}</p>

        <h2>{t.howH}</h2>
        <p>{t.howP} <a href="/hero">{t.readMore}</a></p>

        <h2>{t.whoH}</h2>
        <p>{t.whoP} <a href="https://github.com/Adamwaheed/islandhero" dir="ltr">github.com/Adamwaheed/islandhero</a></p>

        <h2>{t.whatH}</h2>
        <p>{t.whatP}</p>

        <h2>{t.contactH}</h2>
        <p>
          {email ? <>{t.email}: <a href={`mailto:${email}`} dir="ltr">{email}</a></> : <a href="https://github.com/Adamwaheed/islandhero">{t.project}</a>}{" "}
          <a href="/privacy">{t.privacyLink}</a>
        </p>
      </article>
    </main>
  );
}
