import { io } from "next/cache";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/current-user";
import { userCount } from "@/lib/auth";
import { SignOutButton } from "./auth-forms";
import { WorkspaceNav } from "./workspace-nav";
import { Brand } from "./ui";

export async function AuthedShell({ children }: { children: React.ReactNode }) {
  await io();
  const user = await currentUser();
  if (!user) redirect((await userCount()) === 0 ? "/setup" : "/login");
  return (
    <>
      <a className="skip" href="#workspace">
        Skip to content
      </a>
      <header className="app-header">
        <div className="container app-bar">
          <Brand href="/prompts" />
          <WorkspaceNav />
          <div className="profile">
            <span>{user.name}</span>
            <span className="pill">{user.role}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="container workspace" id="workspace" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}
