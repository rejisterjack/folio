import { Suspense } from "react";
import Link from "next/link";
import { CreatePromptForm } from "@/components/prompt-forms";
import { PromptDetail } from "@/components/prompt-detail";
import { Loading } from "@/components/ui";

export const metadata = { title: "Prompt" };
type Props = { searchParams: Promise<{ view?: string }> };
export default function NewPromptPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <NewPrompt searchParams={searchParams} />
    </Suspense>
  );
}
async function NewPrompt({ searchParams }: Props) {
  if ((await searchParams).view === "detail")
    return <PromptDetail params={Promise.resolve({ key: "new" })} />;
  return (
    <div className="sections">
      <div className="stack">
        <div>
          <Link href="/prompts">← Prompts</Link>
        </div>
        <div>
          <h1>New prompt</h1>
          <p className="description">Choose a permanent key for the SDK and a readable name for your team.</p>
        </div>
      </div>
      <CreatePromptForm />
    </div>
  );
}
