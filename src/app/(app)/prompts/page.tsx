import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { listPrompts } from "@/lib/prompts";
import { currentUser } from "@/lib/current-user";
import { Loading, Stamp, promptHref } from "@/components/ui";

export const metadata = { title: "Prompts" };
type Props = { searchParams: Promise<{ q?: string }> };
export default function PromptsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Loading>Loading prompts…</Loading>}>
      <PromptList searchParams={searchParams} />
    </Suspense>
  );
}
async function PromptList({ searchParams }: Props) {
  await io();
  if (!(await currentUser())) redirect("/login");
  const prompts = await listPrompts();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().toLowerCase() : "";
  const filtered = prompts.filter((p) => p.key.includes(query) || p.name.toLowerCase().includes(query));
  return (
    <div className="sections">
      <div className="row spread">
        <div>
          <h1>Prompts</h1>
          <p className="description">Manage versions, compare changes and deploy by environment.</p>
        </div>
        <Link className="primary button" href="/prompts/new">
          New prompt
        </Link>
      </div>
      {prompts.length ? (
        <section className="panel stack" aria-label="Registry">
          <form action="/prompts" method="get" className="row" key={query}>
            <label>
              Find a prompt
              <input
                type="search"
                name="q"
                placeholder="Search by name or key"
                defaultValue={query}
                maxLength={80}
              />
            </label>
            <button className="align-end" type="submit">
              Search
            </button>
            {query && (
              <Link className="button align-end" href="/prompts">
                Clear
              </Link>
            )}
          </form>
          {filtered.length ? (
            <ul className="records">
              {filtered.map((prompt) => (
                <li key={prompt.id}>
                  <Link className="prompt-link" href={promptHref(prompt.key)}>
                    <div className="entry">
                      <div className="row">
                        <strong>{prompt.name}</strong>
                        <code>{prompt.key}</code>
                      </div>
                      {prompt.description && <p className="hint snippet">{prompt.description}</p>}
                    </div>
                    <span className="hint">
                      Updated <Stamp value={prompt.updatedAt} />
                    </span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>No matches. Try a different name or key.</p>
          )}
        </section>
      ) : (
        <section className="panel stack">
          <h2>No prompts yet</h2>
          <p className="description">
            Create a prompt, save your first version and deploy it to development. You can move the same
            version to staging or production later.
          </p>
          <div>
            <Link className="button" href="/prompts/new">
              Create your first prompt
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
