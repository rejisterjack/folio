export type FolioEnvironment = "development" | "staging" | "production";

export type FolioOptions = {
  baseUrl: string;
  apiKey: string;
  /** Milliseconds to reuse a fetched prompt. Defaults to 60_000. Zero bypasses all caching. */
  cacheTtlMs?: number;
  /** Maximum prompt and environment pairs retained per client. Defaults to 256. */
  maxCacheEntries?: number;
  /** Deadline in milliseconds for the entire fetch including JSON parsing. Defaults to 10_000. */
  timeoutMs?: number;
  fetch?: typeof fetch;
};

export type FolioPrompt = {
  content: string;
  version: number;
  env: FolioEnvironment;
};

type CacheEntry = { request: Promise<FolioPrompt>; expiresAt: number };

const environments: FolioEnvironment[] = ["development", "staging", "production"];

function checkPrompt(prompt: string): void {
  if (typeof prompt !== "string" || !/^[a-z][a-z0-9-]{0,63}$/.test(prompt)) {
    throw new TypeError("Invalid Folio prompt key");
  }
}

function checkEnv(env: FolioEnvironment): void {
  if (!environments.includes(env)) throw new TypeError("Invalid Folio environment");
}

function parseResult(body: unknown, prompt: string, env: FolioEnvironment): FolioPrompt {
  if (body && typeof body === "object") {
    const { key, content, version, env: receivedEnv } = body as Partial<FolioPrompt> & { key?: unknown };
    if (
      (key === undefined || key === prompt) &&
      receivedEnv === env &&
      typeof content === "string" &&
      content.length > 0 &&
      typeof version === "number" &&
      Number.isSafeInteger(version) &&
      version >= 1
    ) {
      return { content, version, env };
    }
  }
  throw new Error("Folio get returned an unexpected payload");
}

/** Server-side client. Keep the API key out of browser bundles. */
export class Folio {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly cacheTtlMs: number;
  private readonly maxCacheEntries: number;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly cache = new Map<string, CacheEntry>();

  constructor(options: FolioOptions) {
    const base = new URL(options.baseUrl);
    if (
      !["http:", "https:"].includes(base.protocol) ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    ) {
      throw new TypeError("Invalid Folio base URL");
    }
    if (typeof options.apiKey !== "string" || !options.apiKey.trim() || /\s/.test(options.apiKey)) {
      throw new TypeError("Invalid Folio API key");
    }
    this.baseUrl = base.href.replace(/\/+$/, "");
    this.apiKey = options.apiKey;
    this.cacheTtlMs = options.cacheTtlMs ?? 60_000;
    this.maxCacheEntries = options.maxCacheEntries ?? 256;
    this.timeoutMs = options.timeoutMs ?? 10_000;
    if (!Number.isSafeInteger(this.cacheTtlMs) || this.cacheTtlMs < 0) {
      throw new TypeError("cacheTtlMs must be a nonnegative integer");
    }
    if (!Number.isSafeInteger(this.maxCacheEntries) || this.maxCacheEntries < 1) {
      throw new TypeError("maxCacheEntries must be a positive integer");
    }
    if (!Number.isInteger(this.timeoutMs) || this.timeoutMs < 1 || this.timeoutMs > 2_147_483_647) {
      throw new TypeError("timeoutMs must be an integer between 1 and 2147483647");
    }
    this.fetchImpl = options.fetch ?? globalThis.fetch;
  }

  /** Discard all cached entries, one prompt, or one prompt and environment pair. */
  clearCache(prompt?: string, options?: { env?: FolioEnvironment }): void {
    if (prompt === undefined) {
      this.cache.clear();
      return;
    }
    checkPrompt(prompt);
    if (options?.env !== undefined) checkEnv(options.env);
    for (const env of options?.env === undefined ? environments : [options.env]) {
      this.cache.delete(`${prompt}:${env}`);
    }
  }

  /** Returns prompt content only. Use getPrompt for metadata. */
  async get(prompt: string, options?: { env?: FolioEnvironment }): Promise<string> {
    return (await this.getPrompt(prompt, options)).content;
  }

  async getPrompt(prompt: string, options?: { env?: FolioEnvironment }): Promise<FolioPrompt> {
    const env = options?.env === undefined ? "production" : options.env;
    checkPrompt(prompt);
    checkEnv(env);
    if (this.cacheTtlMs === 0) return this.load(prompt, env);

    const key = `${prompt}:${env}`;
    const hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      if (hit.expiresAt > Date.now()) {
        this.cache.set(key, hit);
        return { ...(await hit.request) };
      }
    }

    // A pending request occupies the same bounded slot as its eventual result.
    // Clearing or evicting it while fetching cannot reinsert the stale result.
    const entry = { request: this.load(prompt, env), expiresAt: Infinity };
    if (this.cache.size >= this.maxCacheEntries) {
      const oldest = this.cache.keys().next();
      if (!oldest.done) this.cache.delete(oldest.value);
    }
    this.cache.set(key, entry);
    try {
      const result = await entry.request;
      entry.expiresAt = Date.now() + this.cacheTtlMs;
      return { ...result };
    } catch (error) {
      if (this.cache.get(key) === entry) this.cache.delete(key);
      throw error;
    }
  }

  private async load(prompt: string, env: FolioEnvironment): Promise<FolioPrompt> {
    const url = new URL(`${this.baseUrl}/api/v1/prompts/${encodeURIComponent(prompt)}`);
    url.searchParams.set("env", env);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const timeout = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () => reject(new Error("Folio get timed out")), {
        once: true,
      });
    });
    try {
      // A custom fetch may ignore the signal, so enforce the deadline here as well.
      const response = await Promise.race([
        this.fetchImpl(url, {
          headers: { authorization: `Bearer ${this.apiKey}` },
          cache: "no-store",
          redirect: "error",
          signal: controller.signal,
        }),
        timeout,
      ]);
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) this.clearCache();
        throw new Error(`Folio get failed (${response.status})`);
      }
      const body: unknown = await Promise.race([
        response.json().catch(() => {
          throw new Error("Folio get returned an unexpected payload");
        }),
        timeout,
      ]);
      return parseResult(body, prompt, env);
    } finally {
      clearTimeout(timer);
    }
  }
}
