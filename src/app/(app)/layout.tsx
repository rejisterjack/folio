import { Suspense } from "react";
import { Loading } from "@/components/ui";
import { AuthedShell } from "@/components/shell";

export const instant = false;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="container">
          <Loading />
        </div>
      }
    >
      <AuthedShell>{children}</AuthedShell>
    </Suspense>
  );
}
