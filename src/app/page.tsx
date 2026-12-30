import Link from "next/link";
import { Brand } from "@/components/ui";
import { RollbackDemo } from "@/components/rollback-demo";

const snippet = `import { Folio } from "@rejisterjack/folio";

const folio = new Folio({
  baseUrl: process.env.FOLIO_URL!,
  apiKey: process.env.FOLIO_API_KEY!,
});

const prompt = await folio.get("support-reply");`;

export default function Home() {
  return (
    <>
      <header className="app-header">
        <div className="container row spread">
          <Brand />
          <nav className="row" aria-label="Main">
            <a href="https://github.com/rejisterjack/folio">GitHub</a>
            <Link className="button" href="/login">
              Open dashboard
            </Link>
          </nav>
        </div>
      </header>
      <main className="container home">
        <div className="hero">
          <div className="hero-text">
            <p className="eyebrow">Self-hosted prompt registry</p>
            <h1>Git for your prompts.</h1>
            <p className="description">
              Compare revisions, deploy to each environment independently and roll back in one click.
            </p>
            <div className="row">
              <a
                className="primary button"
                href="https://vercel.com/new/clone?repository-url=https://github.com/rejisterjack/folio&env=DATABASE_URL,DIRECT_URL,AUTH_SECRET&project-name=folio&repository-name=folio"
              >
                Deploy to Vercel <span aria-hidden="true">↗</span>
              </a>
              <a href="#sdk" className="quiet button">
                Use the SDK ↓
              </a>
            </div>
          </div>
          <RollbackDemo />
        </div>
        <section id="sdk" className="sdk">
          <div className="stack">
            <p className="eyebrow">TypeScript SDK</p>
            <h2>Read the live version.</h2>
            <p className="description">
              Keep the key on your server. The SDK defaults to production and caches each prompt for 60
              seconds. Set <code>cacheTtlMs</code> to <code>0</code> to see a deployment on the next request.
            </p>
            <p>
              <a href="https://www.npmjs.com/package/@rejisterjack/folio">View package on npm ↗</a>
            </p>
          </div>
          <div className="terminal">
            <pre>npm install @rejisterjack/folio</pre>
            <pre>{snippet}</pre>
          </div>
        </section>
      </main>
      <footer className="container row spread">
        <p className="hint">Folio · Prompt version control</p>
        <a href="/api/health">Health check</a>
      </footer>
    </>
  );
}
