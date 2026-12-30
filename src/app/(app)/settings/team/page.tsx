import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { CreateUserForm, RemoveUserButton } from "@/components/settings-forms";
import { Loading } from "@/components/ui";
import { currentUser } from "@/lib/current-user";
import { listTeam } from "@/lib/team";

export const metadata = { title: "Team" };
export default function TeamPage() {
  return (
    <Suspense fallback={<Loading>Loading team…</Loading>}>
      <Team />
    </Suspense>
  );
}
async function Team() {
  await io();
  const user = await currentUser();
  if (!user) redirect("/login");
  const team = await listTeam();
  return (
    <div className="sections">
      <div>
        <h1>Team</h1>
        <p className="description">
          Members can edit and deploy prompts. Admins also manage access and API keys.
        </p>
      </div>
      {user.role === "admin" ? (
        <CreateUserForm />
      ) : (
        <p className="hint">Only admins can add or remove teammates.</p>
      )}
      <section className="panel stack">
        <h2>People with access</h2>
        <ul className="records">
          {team.map((member) => (
            <li key={member.id}>
              <div className="entry">
                <div className="row">
                  <strong>
                    {member.name}
                    {member.id === user.id ? " (you)" : ""}
                  </strong>
                  <span className="pill">{member.role}</span>
                </div>
                <p className="hint">{member.email}</p>
              </div>
              {user.role === "admin" && member.id !== user.id && (
                <RemoveUserButton id={member.id} email={member.email} />
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
