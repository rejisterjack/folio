"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi, useMutation } from "./client-api";
import { Feedback, promptHref } from "./ui";

export function CreatePromptForm() {
  const router = useRouter();
  const action = useMutation();
  return (
    <form
      className="panel stack narrow"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        const form = Object.fromEntries(new FormData(event.currentTarget));
        void action.run(async () => {
          const data = await callApi<{ prompt: { key: string } }>("/api/prompts", {
            method: "POST",
            body: JSON.stringify(form),
          });
          router.push(promptHref(data.prompt.key));
        });
      }}
    >
      <label>
        Key
        <input
          name="key"
          required
          placeholder="customer-support"
          maxLength={64}
          pattern="[a-z][a-z0-9\-]{0,63}"
          aria-describedby="key-note"
          className="mono"
        />
      </label>
      <p id="key-note" className="hint">
        Start with a lowercase letter. Use lowercase letters, digits and hyphens.
      </p>
      <label>
        Name
        <input name="name" required maxLength={80} placeholder="Customer support" />
      </label>
      <label>
        Description
        <textarea name="description" rows={3} maxLength={2000} placeholder="What should this prompt do?" />
      </label>
      <Feedback error={action.error} />
      <div>
        <button type="submit" className="primary" disabled={action.pending}>
          {action.pending ? "Creating…" : "Create prompt"}
        </button>
      </div>
    </form>
  );
}

export function NewVersionForm({ promptKey, latest }: { promptKey: string; latest: number }) {
  const action = useMutation();
  // Keep the version the author started editing even if another action
  // refreshes the current route in the meantime.
  const [base, setBase] = useState<number | null>(null);
  const stale = base !== null && base !== latest;
  return (
    <form
      className="stack"
      method="post"
      onChange={() => setBase(base ?? latest)}
      onSubmit={(event) => {
        event.preventDefault();
        if (stale) return;
        const element = event.currentTarget;
        const form = Object.fromEntries(new FormData(element));
        void action.run(async () => {
          const result = await callApi<{ version: { version: number } }>(
            "/api/prompts/" + encodeURIComponent(promptKey) + "/versions",
            {
              method: "POST",
              body: JSON.stringify({ ...form, expectedVersion: base ?? latest }),
            },
          );
          element.reset();
          setBase(null);
          return "Saved v" + result.version.version + ". Deploy when ready.";
        });
      }}
    >
      <label>
        Message
        <input
          name="message"
          required
          maxLength={500}
          placeholder="Describe the change"
          disabled={action.pending}
        />
      </label>
      <label>
        Content
        <textarea
          name="content"
          required
          className="mono"
          spellCheck={false}
          maxLength={200000}
          rows={9}
          placeholder="Write the full prompt here."
          disabled={action.pending}
        />
      </label>
      {stale && (
        <div className="stack">
          <p role="alert" className="error">
            A newer version is available. Review v{latest} below before saving. Your draft is still here.
          </p>
          <div>
            <button type="button" onClick={() => setBase(latest)}>
              Keep draft and use v{latest} as base
            </button>
          </div>
        </div>
      )}
      <Feedback error={action.error} notice={action.notice} />
      <div className="row">
        <button type="submit" disabled={action.pending || stale} className="primary">
          {action.pending ? "Saving…" : "Save version"}
        </button>
        <span className="hint">Saves a new version without changing deployments.</span>
      </div>
    </form>
  );
}
