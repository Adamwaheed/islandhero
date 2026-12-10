/**
 * Approve or reject island council accounts.
 *
 *   npm run council -- list                 pending councils (and the email they must write from)
 *   npm run council -- show C-1001          one council: places, coordinators, contact numbers
 *   npm run council -- approve C-1001       after the council emailed from its official address
 *   npm run council -- reject C-1001
 *
 * Check before approving: the email to COUNCIL_APPROVAL_EMAIL really came from the address shown here,
 * and that address belongs to the council (its official domain, as listed on the council's website).
 * On the server, run it as the app user so it uses the live database (DATABASE_PATH in /etc/ehee/env).
 */
import "dotenv/config";
import { db } from "../src/lib/db";
import { councilAreas, councilContacts, councilMembers, getCouncilByCode, setStatus, type Council } from "../src/lib/council";
import { sendSmsSafe } from "../src/lib/sms";
import { prettyPhone } from "../src/lib/util";

const [cmd, code] = process.argv.slice(2);
const line = (c: Council) => `${c.code}  ${c.status.padEnd(8)}  ${c.name}  <${c.email}>  ${councilAreas(c.id).join(", ")}`;

async function main() {
  if (cmd === "list" || !cmd) {
    const rows = db().prepare("SELECT * FROM councils ORDER BY status = 'pending' DESC, id DESC").all() as Council[];
    console.log(rows.length ? rows.map(line).join("\n") : "No councils yet.");
  } else if (cmd === "show" && code) {
    const c = getCouncilByCode(code);
    if (!c) throw new Error(`No council with code ${code}.`);
    console.log(line(c));
    for (const m of councilMembers(c.id)) console.log(`  coordinator: ${m.name}  ${prettyPhone(m.phone)}${m.chat_id ? "  (Telegram linked)" : ""}`);
    for (const x of councilContacts(c.id)) console.log(`  ${x.kind}: ${x.label}  ${prettyPhone(x.phone)}`);
  } else if ((cmd === "approve" || cmd === "reject") && code) {
    const c = setStatus(code, cmd === "approve" ? "approved" : "rejected");
    console.log(line(c));
    const first = councilMembers(c.id)[0];
    if (first && cmd === "approve") {
      await sendSmsSafe(first.phone, `IslandHero: ${c.name} (${c.code}) is approved. Open the council dashboard: ${process.env.APP_URL || "islandhero.org"}/council`);
      console.log(`Told ${first.name} by SMS.`);
    }
  } else {
    console.log("Usage: npm run council -- list | show C-1001 | approve C-1001 | reject C-1001");
    process.exitCode = 1;
  }
}
main().catch((e) => { console.error((e as Error).message); process.exitCode = 1; });
