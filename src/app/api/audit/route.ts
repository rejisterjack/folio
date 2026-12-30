import { requireActor } from "@/lib/actors";
import { listAudit } from "@/lib/audit";
import { handle, json } from "@/lib/http";

export async function GET(request: Request) {
  return handle(async () => {
    await requireActor(request);
    const prompt = new URL(request.url).searchParams.get("prompt")?.trim() || undefined;
    const offset = Number(new URL(request.url).searchParams.get("offset") ?? "0");
    if (!Number.isSafeInteger(offset) || offset < 0) return json({ error: "Invalid offset" }, 400);
    return json({ events: await listAudit(prompt, 100, offset) });
  });
}
