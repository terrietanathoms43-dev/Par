"use client";
import Link from "next/link";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="public-main">
      <section className="panel no-tracking">
        <h1>We couldn’t load this page.</h1>
        <p>Check your connection and try again.</p>
        <button className="button primary" onClick={reset}>
          Try again
        </button>
        <Link className="inline-link" href="/">
          Return to tracking
        </Link>
      </section>
    </main>
  );
}
