/**
 * Set or clear the weather alert banner shown on every page.
 *
 *   npm run alert -- show
 *   npm run alert -- set red "Cyclone expected tonight. Stay indoors and away from the beach."
 *   npm run alert -- set orange "Strong winds and rough seas." --shelters "Places the island council has opened"
 *   npm run alert -- clear
 *
 * Copy the level and wording from the Maldives Meteorological Service. Never write your own forecast.
 * On the server, run it as the app user so it uses the live database (DATABASE_PATH in /etc/ehee/env).
 */
import "dotenv/config";
import { ALERT_LABEL, ALERT_LEVELS, activeAlert, clearAlert, setAlert, type AlertLevel } from "../src/lib/alert";

const [cmd, ...rest] = process.argv.slice(2);

function show() {
  const a = activeAlert();
  if (!a) return console.log("No alert is showing.");
  console.log(`${ALERT_LABEL[a.level]} (set ${new Date(a.createdAt).toLocaleString()})\n${a.message}`);
  if (a.shelters) console.log(`Shelters: ${a.shelters}`);
}

try {
  if (cmd === "set") {
    const i = rest.indexOf("--shelters");
    const shelters = i >= 0 ? rest.splice(i, 2)[1] ?? "" : "";
    const [level, ...words] = rest;
    setAlert(level as AlertLevel, words.join(" "), shelters);
    show();
  } else if (cmd === "clear") {
    console.log(clearAlert() ? "Alert cleared. The banner is gone." : "There was no alert to clear.");
  } else if (cmd === "show" || !cmd) {
    show();
  } else {
    console.log(`Usage: npm run alert -- show | clear | set <${ALERT_LEVELS.join("|")}> "message" [--shelters "where to go"]`);
    process.exitCode = 1;
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
