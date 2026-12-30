"use client";
import Link from "next/link";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="auth-page">
      <section className="panel stack">
        <h1>Couldn’t load this page</h1>
        <p>Folio couldn’t retrieve your data. Check the connection and try again.</p>
        <div className="row">
          <button className="primary" onClick={retry}>
            Try again
          </button>
          <Link href="/">Home</Link>
        </div>
      </section>
    </main>
  );
}
