"use client";

import { useState } from "react";
import type { PromptVersionRow } from "@/lib/prompts";
import { callApi, failure } from "./client-api";
import { Stamp } from "./ui";

export function VersionHistory({
  promptKey,
  versions,
}: {
  promptKey: string;
  versions: Omit<PromptVersionRow, "content">[];
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  async function show(version: number) {
    if (pending) return;
    setCopied(false);
    setContent("");
    setError("");
    if (selected === version) {
      setSelected(null);
      return;
    }
    setSelected(version);
    setPending(true);
    try {
      const data = await callApi<{ version: PromptVersionRow }>(
        "/api/prompts/" + encodeURIComponent(promptKey) + "/versions/" + version,
      );
      setContent(data.version.content);
    } catch (e) {
      setError(failure(e));
    } finally {
      setPending(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setError("");
    } catch {
      setError("Clipboard unavailable. Select the text below to copy it manually.");
    }
  }
  return (
    <ol className="records">
      {versions.map((row) => (
        <li key={row.id}>
          <div className="entry">
            <div className="row">
              <strong className="pill">v{row.version}</strong>
              {row.message}
            </div>
            <p className="hint">
              {row.authorEmail ?? "Former teammate"} · <Stamp value={row.createdAt} />
            </p>
          </div>
          <button
            type="button"
            disabled={pending}
            aria-expanded={selected === row.version}
            onClick={() => void show(row.version)}
          >
            {selected !== row.version
              ? "View v" + row.version
              : pending
                ? "Loading…"
                : "Hide v" + row.version}
          </button>
          {selected === row.version && (
            <div className="stack full">
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              {content && (
                <>
                  <pre className="content">{content}</pre>
                  <div>
                    <button type="button" onClick={() => void copy()}>
                      {copied ? "Copied" : "Copy content"}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
