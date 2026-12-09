import { notFound } from "next/navigation";
import RequestStatus from "@/components/RequestStatus";
import { getPublicRequest } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function TrackPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const request = getPublicRequest(code);
  if (!request) notFound();
  return (
    <main className="band askb">
      <div className="askw">
        <div className="card strong"><RequestStatus code={code} initial={request} /></div>
        <p className="sos">Life in danger? Call <b>102 ambulance</b> · <b>118 fire</b> · <b>119 police</b> · <b>191 coast guard</b></p>
      </div>
    </main>
  );
}
