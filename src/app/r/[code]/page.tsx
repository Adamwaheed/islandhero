import { notFound } from "next/navigation";
import RequestStatus from "@/components/RequestStatus";
import { getDict } from "@/lib/i18n/server";
import { getPublicRequest } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function TrackPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const t = await getDict();
  const request = getPublicRequest(code);
  if (!request) notFound();
  return (
    <main className="band askb">
      <div className="askw">
        <div className="card strong"><RequestStatus code={code} initial={request} /></div>
        <p className="sos">{t.sos.short} <b>{t.sos.ambulance}</b> · <b>{t.sos.fire}</b> · <b>{t.sos.police}</b> · <b>{t.sos.coast}</b></p>
      </div>
    </main>
  );
}
