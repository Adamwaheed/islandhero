"use client";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { AdminRequest } from "@/lib/admin";
import { NOTE_MAX, OUTCOMES, type Outcome, outcomesFor } from "@/lib/outcomes";

export type OutcomeAnswer = { outcome: Outcome; note: string };

/** Asked whenever a request is finished: what happened, in words everyone can read. Cancelling changes nothing. */
export default function AdminOutcome({ request: r, status, onAnswer }: { request: AdminRequest; status: "done" | "cancelled"; onAnswer: (a: OutcomeAnswer | null) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const options = outcomesFor(status, !!r.heroId);
  const [outcome, setOutcome] = useState<Outcome | null>(options.find((o) => o === r.outcome) ?? null);
  const [note, setNote] = useState(r.status === status ? r.outcomeNote ?? "" : "");

  useEffect(() => { box.current?.showModal(); }, []);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (outcome) onAnswer({ outcome, note });
  };

  return (
    <dialog className="ad-dlg" ref={box} aria-labelledby="dlg-t" onCancel={(e) => { e.preventDefault(); onAnswer(null); }}>
      <form onSubmit={save}>
        <div>
          <h2 id="dlg-t">How was {r.code} {status === "done" ? "resolved" : "closed"}?</h2>
          <p className="muted">Everyone can see this on the website.</p>
        </div>
        <fieldset>
          <legend className="sr">What happened</legend>
          {options.map((o) => (
            <label key={o}><input type="radio" name="outcome" value={o} checked={outcome === o} onChange={() => setOutcome(o)} required /> {OUTCOMES[o].text}</label>
          ))}
        </fieldset>
        <label className="nt">Tell the public more (optional)
          <textarea rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} placeholder={status === "done" ? "We found a car and took them to hospital." : "We called three times but got no answer."} />
        </label>
        <p className="muted">Please don’t include names or phone numbers.</p>
        <div className="bt">
          <button type="button" className="btn ghost" onClick={() => onAnswer(null)}>Cancel</button>
          <button className="btn" disabled={!outcome}>{r.status === status ? "Save" : status === "done" ? "Mark as done" : "Close request"}</button>
        </div>
      </form>
    </dialog>
  );
}
