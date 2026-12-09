import { ALERT_LABEL, activeAlert } from "@/lib/alert";

const MV_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Indian/Maldives", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});

/** Weather alert strip at the top of every page. Hidden when no alert is set (see scripts/alert.ts). */
export default function AlertBanner() {
  const a = activeAlert();
  if (!a) return null;
  return (
    <div className={`alertbar a-${a.level}`} role="alert">
      <div className="in">
        <p className="ab-lvl"><b>{ALERT_LABEL[a.level]}</b> <span>· updated {MV_TIME.format(a.createdAt)}</span></p>
        <p className="ab-msg">{a.message}</p>
        {a.shelters && <p className="ab-shel"><b>Shelters:</b> {a.shelters}</p>}
        <p className="ab-src">
          Official updates: <a href="https://www.meteorology.gov.mv" target="_blank" rel="noopener noreferrer">Maldives Meteorological Service</a>
          {" · "}<a href="https://ndma.gov.mv" target="_blank" rel="noopener noreferrer">National Disaster Management Authority</a>
          {" · "}Life in danger? Call <a href="tel:119">119</a> or <a href="tel:191">191</a>
        </p>
      </div>
    </div>
  );
}
