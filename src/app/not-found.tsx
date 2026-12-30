import Link from "next/link";
export default function NotFound() {
  return (
    <div className="auth-page">
      <section className="panel stack">
        <h1>Page not found</h1>
        <p>This page may have moved, or the prompt key may be incorrect.</p>
        <Link className="primary button" href="/prompts">
          Back to prompts
        </Link>
      </section>
    </div>
  );
}
