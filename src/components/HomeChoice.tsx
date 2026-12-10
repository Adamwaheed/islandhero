"use client";

/** The two big choices at the top of the home page. Asking for help comes first and is the biggest. */
export default function HomeChoice() {
  const ask = (e: React.MouseEvent) => {
    e.preventDefault();
    const box = document.getElementById("need") as HTMLTextAreaElement | null;
    document.getElementById("ask-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => box?.focus({ preventScroll: true }), 350);
  };
  return (
    <div className="choice">
      <a className="ch ch-ask" href="#ask-form" onClick={ask}>
        <span className="ic" aria-hidden="true">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 5.5 5.5 5.5 0 0 1 21.5 12C19 16.5 12 21 12 21z" /></svg>
        </span>
        <span className="tx"><b>Ask for help</b><span>A neighbour on your island answers, usually in minutes</span></span>
        <span className="go" aria-hidden="true">→</span>
      </a>
      <a className="ch ch-hero" href="/hero">
        <span className="ic" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>
        </span>
        <span className="tx"><b>Become a Hero</b><span>Help people on your island</span></span>
        <span className="go" aria-hidden="true">→</span>
      </a>
    </div>
  );
}
