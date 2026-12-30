import { requireActor } from "@/lib/actors";
import { compareLines } from "@/lib/diff";
import { handle, json } from "@/lib/http";
import { getVersion } from "@/lib/prompts";
import { parsePromptKey, parseVersionNumber } from "@/lib/validate";

type Params = { params: Promise<{ key: string }> };

export async function GET(request: Request, { params }: Params) {
  return handle(async () => {
    await requireActor(request);
    const { key: rawKey } = await params;
    const key = parsePromptKey(rawKey);
    const url = new URL(request.url);
    const from = parseVersionNumber(Number(url.searchParams.get("from")));
    const to = parseVersionNumber(Number(url.searchParams.get("to")));
    const rawPage = url.searchParams.get("page");
    const page = rawPage === null ? 1 : parseVersionNumber(Number(rawPage));
    const leftVersion = getVersion(key, from);
    const [left, right] = await Promise.all([leftVersion, from === to ? leftVersion : getVersion(key, to)]);
    const pageSize = 150;
    const result = compareLines(
      left.content,
      right.content,
      (page - 1) * pageSize,
      rawPage === null ? Infinity : pageSize,
    );
    return json({
      from: left.version,
      to: right.version,
      ...result,
      ...(rawPage === null ? {} : { page, pageSize }),
    });
  });
}
