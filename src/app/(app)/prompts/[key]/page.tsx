import { Suspense } from "react";
import { PromptDetail } from "@/components/prompt-detail";
import { Loading } from "@/components/ui";
export const metadata = { title: "Prompt" };
export default function PromptPage({ params }: { params: Promise<{ key: string }> }) {
  return (
    <Suspense fallback={<Loading>Loading prompt…</Loading>}>
      <PromptDetail params={params} />
    </Suspense>
  );
}
