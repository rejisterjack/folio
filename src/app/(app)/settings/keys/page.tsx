import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { KeyManager } from "@/components/settings-forms";
import { Loading } from "@/components/ui";
import { listApiKeys } from "@/lib/api-keys";
import { currentUser } from "@/lib/current-user";

export const metadata = { title: "API keys" };
export default function KeysPage() {
  return (
    <Suspense fallback={<Loading>Loading keys…</Loading>}>
      <Keys />
    </Suspense>
  );
}
async function Keys() {
  await io();
  const user = await currentUser();
  if (!user) redirect("/login");
  return (
    <div className="sections">
      <div>
        <h1>API keys</h1>
        <p className="description">
          Server-side keys can read deployed prompts across all environments. Keep them out of browser code.
        </p>
      </div>
      {user.role === "admin" ? (
        <KeyManager keys={await listApiKeys()} />
      ) : (
        <p className="panel">Only admins can manage API keys.</p>
      )}
    </div>
  );
}
