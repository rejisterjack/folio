import { randomUUID } from "node:crypto";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Error &&
    (("sqlState" in error && error.sqlState === "23505") ||
      ("code" in error && error.code === "23505"))
  );
}

/** Never infer the browser's origin from arbitrary forwarded headers. */
export function assertSameOrigin(request: Request): void {
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if (site !== null && site !== "same-origin") {
    throw new HttpError(403, "Same-origin request required");
  }
  // Direct API clients may omit Origin. Browser mutations supply either Origin
  // or Fetch Metadata and are additionally protected by SameSite cookies.
  if (origin === null) return;
  const url = new URL(request.url);
  const protocol = process.env.VERCEL === "1" ? "https:" : url.protocol;
  const host = request.headers.get("host") ?? url.host;
  const expected = process.env.FOLIO_ORIGIN?.trim() || protocol + "//" + host;
  if (!URL.canParse(expected) || origin !== new URL(expected).origin || origin === "null") {
    throw new HttpError(403, "Same-origin request required");
  }
}

// A 200,000-character prompt can occupy six bytes per escaped JSON character.
const MAX_BODY_BYTES = 1_250_000;

export async function readJson(request: Request): Promise<unknown> {
  const media = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (media !== "application/json") throw new HttpError(415, "Use application/json");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Invalid JSON");
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        throw new HttpError(413, "Request body too large");
      }
      chunks.push(value);
    }
    const text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size));
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Invalid JSON");
  } finally {
    reader.releaseLock();
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function json(data: unknown, status = 200, extra?: HeadersInit): Response {
  const headers = new Headers(extra);
  headers.set("content-type", "application/json");
  headers.set("cache-control", "private, no-store");
  headers.set("x-content-type-options", "nosniff");
  if (status === 429) headers.set("retry-after", "60");
  return new Response(JSON.stringify(data), { status, headers });
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  const requestId = randomUUID();
  const started = Date.now();
  let response: Response;
  try {
    response = await fn();
  } catch (error) {
    response = error instanceof HttpError
      ? json({ error: error.message }, error.status)
      : json({ error: "Internal error" }, 500);
  }
  response.headers.set("x-request-id", requestId);
  // DB error messages, request URLs and bodies may contain credentials.
  const log = response.status >= 500 ? console.error : console.info;
  log(JSON.stringify({ requestId, status: response.status, durationMs: Date.now() - started }));
  return response;
}
