import { Suspense } from "react";
import { AuthPage } from "@/components/auth-page";
import { Loading } from "@/components/ui";
export const instant = false;
export const metadata = { title: "Setup" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <AuthPage setup />
    </Suspense>
  );
}
