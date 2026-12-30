"use client";

import { useLayoutEffect, useState } from "react";
import { callApi, useMutation } from "./client-api";
import { Feedback, Stamp } from "./ui";

type KeyRow = { id: string; name: string; prefix: string; createdAt: string; revokedAt: string | null };

export function KeyManager({ keys }: { keys: KeyRow[] }) {
  const action = useMutation();
  const [issued, setIssued] = useState<{ id: string; secret: string } | null>(null);
  const [copyState, setCopyState] = useState("");
  useLayoutEffect(() => {
    // Discard the one-time secret when navigating away, including cached pages.
    const hide = () => setIssued(null);
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("pagehide", hide);
      hide();
    };
  }, []);
  async function copy() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.secret);
      setCopyState("Copied");
    } catch {
      setCopyState("Clipboard unavailable. Select and copy the key manually.");
    }
  }
  function revoke(row: KeyRow) {
    if (!window.confirm("Revoke " + row.name + "? Applications using this key will lose access.")) return;
    void action.run(async () => {
      await callApi("/api/api-keys/" + encodeURIComponent(row.id), { method: "DELETE" });
      if (row.id === issued?.id) setIssued(null);
      return "Key revoked.";
    });
  }
  return (
    <section className="panel stack" aria-label="Manage API keys">
      <form
        className="row"
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const el = event.currentTarget;
          const body = Object.fromEntries(new FormData(el));
          void action.run(async () => {
            const result = await callApi<{ key: { id: string; secret: string } }>("/api/api-keys", {
              method: "POST",
              body: JSON.stringify(body),
            });
            setIssued(result.key);
            setCopyState("");
            el.reset();
            return "Key created.";
          });
        }}
      >
        <label>
          Key name
          <input name="name" maxLength={80} required placeholder="Support agent" />
        </label>
        <button className="primary align-end" type="submit" disabled={action.pending || !!issued}>
          Create key
        </button>
      </form>
      <Feedback error={action.error} notice={action.notice} />
      {issued && (
        <div className="secret stack">
          <p>Copy this secret now. It will not be shown again.</p>
          <code data-testid="api-secret">{issued.secret}</code>
          <div className="row">
            <button onClick={() => void copy()}>Copy key</button>
            <button onClick={() => setIssued(null)}>Hide key</button>
            <span role="status">{copyState}</span>
          </div>
        </div>
      )}
      {keys.length ? (
        <ul className="records">
          {keys.map((row) => (
            <li key={row.id}>
              <div className="entry">
                <strong>{row.name}</strong>
                <p className="hint">
                  <code>{row.prefix}…</code> · Created <Stamp value={row.createdAt} />
                </p>
              </div>
              {row.revokedAt ? (
                <span className="hint">
                  Revoked <Stamp value={row.revokedAt} />
                </span>
              ) : (
                <button
                  className="danger"
                  type="button"
                  disabled={action.pending}
                  onClick={() => revoke(row)}
                >
                  Revoke
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="description">No keys yet. Create one for each application that reads prompts.</p>
      )}
    </section>
  );
}

export function CreateUserForm() {
  const action = useMutation();
  return (
    <form
      className="panel stack"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        const element = event.currentTarget;
        const data = Object.fromEntries(new FormData(element));
        void action.run(async () => {
          await callApi("/api/users", { method: "POST", body: JSON.stringify(data) });
          element.reset();
          return "Teammate added.";
        });
      }}
    >
      <h2>Add a teammate</h2>
      <p className="hint">Share access details privately. Folio does not send an invitation email.</p>
      <div className="form-grid">
        <label>
          Name
          <input name="name" autoComplete="off" maxLength={80} required />
        </label>
        <label>
          Email
          <input name="email" type="email" autoComplete="off" maxLength={254} required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={200}
            placeholder="At least 8 characters"
            required
          />
        </label>
        <label>
          Role
          <select name="role">
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        </label>
      </div>
      <Feedback error={action.error} notice={action.notice} />
      <div>
        <button className="primary" type="submit" disabled={action.pending}>
          {action.pending ? "Adding…" : "Add teammate"}
        </button>
      </div>
    </form>
  );
}

export function RemoveUserButton({ id, email }: { id: string; email: string }) {
  const action = useMutation();
  return (
    <div className="row">
      <button
        className="danger"
        disabled={action.pending}
        type="button"
        onClick={() => {
          if (window.confirm("Remove " + email + "? Their sessions and API keys will stop working."))
            void action.run(async () => {
              await callApi("/api/users/" + encodeURIComponent(id), { method: "DELETE" });
              return "Teammate removed.";
            });
        }}
      >
        Remove
      </button>
      <Feedback error={action.error} />
    </div>
  );
}
