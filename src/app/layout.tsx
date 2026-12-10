import type { Metadata, Viewport } from "next";
import { LangProvider } from "@/components/Lang";
import { dirOf } from "@/lib/i18n";
import { getDict, getLang } from "@/lib/i18n/server";
import "./globals.css";

// every page reads the live weather alert and the language cookie, so nothing is pre-rendered at build time
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDict();
  return { title: t.meta.title, description: t.meta.description };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#d7263d" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} dir={dirOf(lang)}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* Latin text. Dhivehi uses Faruma from the device, or Noto Sans Thaana served from /fonts (see globals.css) */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body><LangProvider lang={lang}>{children}</LangProvider></body>
    </html>
  );
}
