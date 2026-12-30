"use client";

import { useState } from "react";
import { callApi, useMutation } from "./client-api";
import { Feedback } from "./ui";

const ENVS = ["development", "staging", "production"] as const;
type Deployment = { env: string; version: number; previousVersion: number | null; revision: string | null };
type Version = { version: number; message: string };

export function DeployControls({
  promptKey,
  deployments,
  versions,
}: {
  promptKey: string;
  deployments: Deployment[];
  versions: Version[];
}) {
  const [version, setVersion] = useState(versions[0]?.version);
  const [message, setMessage] = useState("");
  const action = useMutation();
  if (!versions.length) return <p className="description">Save the first version to start deploying.</p>;
  const byEnv = new Map(deployments.map((d) => [d.env, d]));
  function change(env: string, mode: "deploy" | "rollback" | "restore") {
    const current = byEnv.get(env);
    const target = mode === "rollback" ? current?.previousVersion : version;
    if (!target || current?.version === target) return;
    void action.run(async () => {
      await callApi(
        "/api/prompts/" + encodeURIComponent(promptKey) + (mode === "deploy" ? "/deployments" : "/rollback"),
        {
          method: "POST",
          body: JSON.stringify({
            env,
            expectedVersion: current?.version ?? 0,
            expectedRevision: current?.revision ?? null,
            ...(mode === "rollback" ? {} : { version: target }),
            ...(message.trim() ? { message: message.trim() } : {}),
          }),
        },
      );
      setMessage("");
      return (mode === "deploy" ? "Deployed" : "Restored") + " v" + target + " to " + env + ".";
    });
  }
  return (
    <div className="stack">
      <div className="form-grid">
        <label>
          Version
          <select
            name="version"
            disabled={action.pending}
            value={version}
            onChange={(event) => setVersion(Number(event.target.value))}
          >
            {versions.map((v) => (
              <option key={v.version} value={v.version}>
                v{v.version}
                {v.message ? " — " + v.message : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Deployment note{" "}
          <input
            placeholder="Optional reason for this change"
            disabled={action.pending}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={500}
          />
        </label>
      </div>
      <ul className="records">
        {ENVS.map((env) => {
          const current = byEnv.get(env);
          const previous = current?.previousVersion;
          const active = current?.version === version;
          return (
            <li key={env} data-env={env}>
              <div className="row">
                <strong className="environment">{env}</strong>
                <span className={current ? "pill active" : "pill"}>
                  {current ? "v" + current.version : "Not deployed"}
                </span>
              </div>
              <div className="row">
                {previous && previous !== current?.version ? (
                  <button disabled={action.pending} onClick={() => change(env, "rollback")}>
                    Roll back to v{previous}
                  </button>
                ) : null}
                {current && version < current.version && version !== previous ? (
                  <button
                    disabled={action.pending}
                    className="primary"
                    onClick={() => change(env, "restore")}
                  >
                    Restore v{version}
                  </button>
                ) : version !== previous ? (
                  <button
                    className="primary"
                    disabled={active || action.pending}
                    onClick={() => change(env, "deploy")}
                  >
                    {active ? "v" + version + " is live" : "Deploy v" + version}
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <Feedback error={action.error} notice={action.notice} />
      <p className="hint">
        Roll back returns that environment to its previous deployment. To restore another version, select it
        above. SDK caches may take up to their configured lifetime to refresh.
      </p>
    </div>
  );
}
