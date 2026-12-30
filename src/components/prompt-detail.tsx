import Link from "next/link";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getPrompt, getDeployments, listVersionSummaries, listDeploymentHistory } from "@/lib/prompts";
import { listAudit } from "@/lib/audit";
import { currentUser } from "@/lib/current-user";
import { HttpError } from "@/lib/http";
import { NewVersionForm } from "./prompt-forms";
import { DeployControls } from "./deploy-controls";
import { DiffPanel } from "./diff-view";
import { VersionHistory } from "./version-history";
import { Events } from "./events";
import { Stamp } from "./ui";

async function load(key: string) {
  try {
    const [prompt, versions, deployments, history, events] = await Promise.all([
      getPrompt(key),
      listVersionSummaries(key),
      getDeployments(key),
      listDeploymentHistory(key, 20),
      listAudit(key, 5),
    ]);
    return { prompt, versions, deployments, history, events };
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  }
}

export async function PromptDetail({ params }: { params: Promise<{ key: string }> }) {
  await io();
  if (!(await currentUser())) redirect("/login");
  const { key } = await params;
  if (!/^[a-z][a-z0-9-]{0,63}$/.test(key)) notFound();
  const { prompt, versions, deployments, history, events } = await load(key);
  const latest = versions[0]?.version ?? 0;
  return (
    <div className="sections">
      <div className="stack">
        <div className="row hint">
          <Link href="/prompts">Prompts</Link>
          <span aria-hidden="true">/</span>
          <code>{key}</code>
        </div>
        <div>
          <h1>{prompt.name}</h1>
          {prompt.description && <p className="description">{prompt.description}</p>}
        </div>
        {latest > 0 && (
          <nav aria-label="Prompt sections" className="row section-nav">
            {latest > 1 && <a href="#diff">Diff</a>}
            <a href="#deployments">Deployments</a>
            <a href="#editor">New version</a>
            <a href="#versions">History</a>
            <a href="#changes">Audit</a>
          </nav>
        )}
      </div>
      {latest > 1 && (
        <section id="diff" className="panel stack">
          <h2>Diff</h2>
          <DiffPanel key={key + ":" + latest} promptKey={key} versions={versions.map((v) => v.version)} />
        </section>
      )}
      {latest > 0 && (
        <section id="deployments" className="panel stack">
          <h2>Deployments</h2>
          <DeployControls
            key={key + ":" + latest}
            promptKey={key}
            deployments={deployments}
            versions={versions.map(({ version, message }) => ({ version, message }))}
          />
        </section>
      )}
      <section id="editor" className="panel stack">
        <h2>{latest ? "New version" : "First version"}</h2>
        <NewVersionForm key={key} promptKey={key} latest={latest} />
      </section>
      {latest > 0 && (
        <section id="versions" className="panel stack">
          <h2>Version history</h2>
          <VersionHistory key={key} promptKey={key} versions={versions} />
        </section>
      )}
      {history.length > 0 && (
        <section className="panel stack">
          <h2>Deployment history</h2>
          <ol className="records">
            {history.map((item) => (
              <li key={item.id}>
                <div className="entry">
                  <div className="row">
                    <strong className="environment">{item.env}</strong>
                    <span>
                      {item.action === "rollback" ? "Rolled back" : "Deployed"}{" "}
                      {item.previousVersion ? "v" + item.previousVersion + " → " : ""}v{item.version}
                    </span>
                  </div>
                  {item.message && <p>{item.message}</p>}
                  <p className="hint">{item.actorEmail}</p>
                </div>
                <Stamp value={item.createdAt} />
              </li>
            ))}
          </ol>
          {history.length === 20 && (
            <p className="hint">Showing the latest 20 changes. See Audit for older deployments.</p>
          )}
        </section>
      )}
      <section id="changes" className="panel stack">
        <div className="row spread">
          <h2>Recent audit</h2>
          <Link href={"/audit?prompt=" + key}>All changes</Link>
        </div>
        <Events events={events} />
      </section>
    </div>
  );
}
