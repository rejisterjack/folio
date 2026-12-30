import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { listAudit } from "@/lib/audit";
import { currentUser } from "@/lib/current-user";
import { Events } from "@/components/events";
import { Loading } from "@/components/ui";

export const metadata = { title: "Audit" };
type Props = { searchParams: Promise<{ prompt?: string | string[]; page?: string | string[] }> };
export default function AuditPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Loading>Loading audit…</Loading>}>
      <AuditList searchParams={searchParams} />
    </Suspense>
  );
}
async function AuditList({ searchParams }: Props) {
  await io();
  if (!(await currentUser())) redirect("/login");
  const params = await searchParams;
  const raw = typeof params.prompt === "string" ? params.prompt.trim() : "";
  const rawPage = typeof params.page === "string" ? Number(params.page) : 1;
  const page = Number.isSafeInteger(rawPage) && rawPage >= 1 && rawPage <= 1000000 ? rawPage : 1;
  const valid = !raw || /^[a-z][a-z0-9-]{0,63}$/.test(raw);
  const limit = 50;
  const events = valid ? await listAudit(raw || undefined, limit + 1, (page - 1) * limit) : [];
  const href = (n: number) =>
    "/audit?" + new URLSearchParams({ page: String(n), ...(raw ? { prompt: raw } : {}) });
  return (
    <div className="sections">
      <div>
        <h1>Audit</h1>
        <p className="description">Review changes to prompts, deployments and registry access.</p>
      </div>
      <section className="panel stack" aria-label="Activity">
        <form className="row" key={raw} method="get" action="/audit">
          <label>
            Prompt key
            <input name="prompt" defaultValue={raw} placeholder="All prompts" maxLength={64} />
          </label>
          <button type="submit" className="primary align-end">
            Filter
          </button>
          {(raw || page > 1) && (
            <Link href="/audit" className="button align-end">
              Clear
            </Link>
          )}
        </form>
        {valid ? (
          <Events events={events.slice(0, limit)} />
        ) : (
          <p className="error" role="alert">
            Enter a valid prompt key.
          </p>
        )}
        {(page > 1 || events.length > limit) && (
          <nav aria-label="Activity pages" className="row">
            {page > 1 && (
              <Link className="button" href={href(page - 1)}>
                Newer
              </Link>
            )}
            <span>Page {page}</span>
            {events.length > limit && (
              <Link className="button" href={href(page + 1)}>
                Older
              </Link>
            )}
          </nav>
        )}
      </section>
    </div>
  );
}
