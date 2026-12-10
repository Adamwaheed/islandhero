import { outcomeText } from "@/lib/outcomes";
import type { PublicRequest } from "@/lib/queries";

/** How a finished request ended, for everyone. */
export default function Resolution({ r }: { r: PublicRequest }) {
  return (
    <div className={`resv ${r.status}`}>
      <span className="l">How it was resolved</span>
      <b>{r.outcome === "hero" && r.hero ? `${r.hero} helped` : outcomeText(r)}</b>
      {r.outcomeNote && <p>{r.outcomeNote}</p>}
    </div>
  );
}
