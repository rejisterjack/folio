"use client";

import { callApi, useMutation } from "./client-api";
import { Feedback } from "./ui";

export function AuthForm({ setup = false }: { setup?: boolean }) {
  const action = useMutation();
  return (
    <form
      className="stack"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        const body = Object.fromEntries(new FormData(event.currentTarget));
        void action.run(async () => {
          await callApi(setup ? "/api/auth/setup" : "/api/auth/login", {
            method: "POST",
            body: JSON.stringify(body),
          });
          // Drop the previous account's entire navigation cache.
          window.location.replace("/prompts");
        });
      }}
    >
      {setup && (
        <label>
          Name
          <input required name="name" autoComplete="name" maxLength={80} />
        </label>
      )}
      <label>
        Email
        <input required name="email" type="email" autoComplete="email" maxLength={254} />
      </label>
      <label>
        Password
        <input
          required
          name="password"
          type="password"
          minLength={8}
          maxLength={200}
          autoComplete={setup ? "new-password" : "current-password"}
        />
      </label>
      {setup && <p className="hint">Use at least 8 characters.</p>}
      <Feedback error={action.error} />
      <button type="submit" disabled={action.pending} className="primary">
        {action.pending ? "Please wait…" : setup ? "Create admin account" : "Sign in"}
      </button>
    </form>
  );
}

export function SignOutButton() {
  const action = useMutation();
  return (
    <div>
      <button
        type="button"
        className="quiet"
        disabled={action.pending}
        onClick={() =>
          void action.run(async () => {
            await callApi("/api/auth/logout", { method: "POST" });
            window.location.replace("/login");
          })
        }
      >
        {action.pending ? "Signing out…" : "Sign out"}
      </button>
      <Feedback error={action.error} />
    </div>
  );
}
