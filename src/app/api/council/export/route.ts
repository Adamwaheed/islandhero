import { councilRequests, requireCouncil } from "@/lib/council";
import { sessionPhone } from "@/lib/session";
import { jsonError, prettyPhone } from "@/lib/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MV = new Intl.DateTimeFormat("en-GB", { timeZone: "Indian/Maldives", dateStyle: "short", timeStyle: "short" });
const cell = (v: unknown) => {
  const s = String(v ?? "");
  // quote for CSV, and stop spreadsheet apps from running text that starts like a formula
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replaceAll('"', '""')}"`;
};

/** CSV of the council's requests from the last 30 days, for the authorities. */
export async function GET() {
  try {
    const { council, areas } = requireCouncil(await sessionPhone());
    const rows = councilRequests(areas, 30);
    const head = ["Code", "Posted (Maldives time)", "Place", "Status", "Category", "Urgency", "Who is with them", "Need", "Phone", "House or landmark", "Hero", "Heroes alerted", "Escalated", "Same as"];
    const lines = rows.map((r) => [r.code, MV.format(r.created_at), r.area, r.status, r.category, r.urgency ?? "", (r.needs || "").replaceAll(",", ", "), r.text,
      prettyPhone(r.phone), r.place, r.hero ?? "", r.alerted, r.escalated_at ? "yes" : "", r.merged_into ?? ""].map(cell).join(","));
    const csv = "﻿" + [head.map(cell).join(","), ...lines].join("\r\n");
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${council.code}-requests.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return jsonError(e);
  }
}
