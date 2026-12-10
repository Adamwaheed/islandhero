import { ALERT_LABEL, activeAlert } from "@/lib/alert";
import s from "./AlertBanner.module.css";

const MV_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Indian/Maldives", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});

/**
 * Weather alert strip at the top of every public page, set by an admin with `npm run alert` (scripts/alert.ts).
 * Hidden when no alert is set. The message is shown exactly as typed, so it can be in English, Dhivehi or both.
 */
export default function AlertBanner() {
  const a = activeAlert();
  if (!a) return null;
  return (
    <div className={`${s.bar} ${s[a.level]}`} role="alert">
      <div className={s.in}>
        <p className={s.lvl}><b>{ALERT_LABEL[a.level]}</b> <span>· updated {MV_TIME.format(a.createdAt)}</span></p>
        <p className={s.msg} dir="auto">{a.message}</p>
        {a.shelters && <p className={s.small}><b>Shelters:</b> <bdi>{a.shelters}</bdi></p>}
        <p className={s.small}>
          Official updates: <a href="https://www.meteorology.gov.mv" target="_blank" rel="noopener noreferrer">Maldives Meteorological Service</a>
          {" · "}<a href="https://ndma.gov.mv" target="_blank" rel="noopener noreferrer">National Disaster Management Authority</a>
          {" · "}Life in danger? Call <a href="tel:119">119</a> or <a href="tel:191">191</a>
        </p>
      </div>
    </div>
  );
}
