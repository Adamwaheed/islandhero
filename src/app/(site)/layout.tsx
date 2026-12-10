import AlertBanner from "@/components/AlertBanner";
import SiteChrome from "@/components/SiteChrome";

// every public page shows the live weather alert, so none is pre-rendered at build time
export const dynamic = "force-dynamic";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AlertBanner />
      <SiteChrome>{children}</SiteChrome>
    </>
  );
}
