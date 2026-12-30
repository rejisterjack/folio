import { io } from "next/cache";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/current-user";
import { userCount } from "@/lib/auth";
import { Brand } from "./ui";
import { AuthForm } from "./auth-forms";

export async function AuthPage({ setup = false }: { setup?: boolean }) {
  await io();
  const [user, total] = await Promise.all([currentUser(), userCount()]);
  if (user) redirect("/prompts");
  if (setup && total > 0) redirect("/login");
  if (!setup && !total) redirect("/setup");
  return (
    <main className="auth-page">
      <section className="panel stack">
        <Brand />
        <div>
          <h1>{setup ? "Create the first admin" : "Sign in"}</h1>
          <p className="description">
            {setup
              ? "Setup closes as soon as the first administrator creates an account."
              : "Access your team’s prompt registry."}
          </p>
        </div>
        <AuthForm setup={setup} />
        {!setup && (
          <p className="hint">Need access? Ask your registry administrator to add you to the team.</p>
        )}
      </section>
    </main>
  );
}
