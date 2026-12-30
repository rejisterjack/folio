import { requireActor } from "@/lib/actors";
import { handle, json } from "@/lib/http";
import { getVersion } from "@/lib/prompts";
import { parsePromptKey, parseVersionNumber } from "@/lib/validate";

type Params = { params: Promise<{ key: string; version: string }> };

export async function GET(request: Request, { params }: Params) {
  return handle(async () => {
    await requireActor(request);
    const { key, version } = await params;
    const number = parseVersionNumber(/^[1-9]\d*$/.test(version) ? Number(version) : NaN);
    return json({ version: await getVersion(parsePromptKey(key), number) });
  });
}
