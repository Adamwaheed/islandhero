import SiteChrome from "@/components/SiteChrome";

export default function NotFound() {
  return (
    <SiteChrome>
      <main className="band" style={{ minHeight: "70vh" }}>
        <div className="wrap">
          <h2>We couldn’t find that page</h2>
          <p className="muted">The link may be old or mistyped.</p>
          <a className="btn" href="/">Go to the home page</a>
        </div>
      </main>
    </SiteChrome>
  );
}
