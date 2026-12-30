import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Folio } from "./index.ts";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Folio SDK", () => {
  it("fetches prompt content with bearer token", async () => {
    let seen: Request | undefined;
    const folio = new Folio({
      baseUrl: "https://folio.example/",
      apiKey: "fo_test",
      cacheTtlMs: 0,
      fetch: async (input, init) => {
        seen = new Request(input, init);
        return jsonResponse({ content: "You are helpful.", version: 3, env: "production" });
      },
    });

    assert.equal(await folio.get("system"), "You are helpful.");
    assert.ok(seen);
    assert.equal(seen.headers.get("authorization"), "Bearer fo_test");
    const url = new URL(seen.url);
    assert.equal(url.pathname, "/api/v1/prompts/system");
    assert.equal(url.searchParams.get("env"), "production");
  });

  it("getPrompt returns content, version, and env", async () => {
    const folio = new Folio({
      baseUrl: "https://folio.example",
      apiKey: "fo_test",
      cacheTtlMs: 0,
      fetch: async () => jsonResponse({ content: "You are helpful.", version: 3, env: "staging" }),
    });
    assert.deepEqual(await folio.getPrompt("system", { env: "staging" }), {
      content: "You are helpful.",
      version: 3,
      env: "staging",
    });
  });

  it("throws when the request fails", async () => {
    const folio = new Folio({
      baseUrl: "https://folio.example",
      apiKey: "fo_test",
      cacheTtlMs: 0,
      fetch: async () => jsonResponse({ error: "no" }, 401),
    });
    await assert.rejects(() => folio.get("system"), /401/);
  });
});

describe("cache and request handling", () => {
  const base = { baseUrl: "https://folio.example", apiKey: "fo_test" };
  const valid = { key: "system", content: "First", env: "production", version: 1 };

  it("isolates environment caches, copies results and expires on the TTL boundary", async (t) => {
    let now = 100;
    t.mock.method(Date, "now", () => now);
    let reads = 0;
    const client = new Folio({
      ...base,
      cacheTtlMs: 30,
      fetch: async (url) =>
        jsonResponse({
          ...valid,
          env: new URL(String(url)).searchParams.get("env"),
          version: ++reads,
        }),
    });
    const result = await client.getPrompt("system");
    result.content = "Edited externally";
    assert.equal(await client.get("system"), "First");
    assert.equal((await client.getPrompt("system", { env: "staging" })).version, 2);
    now += 29;
    assert.equal((await client.getPrompt("system")).version, 1);
    now++;
    assert.equal((await client.getPrompt("system")).version, 3);
    client.clearCache("system", { env: "staging" });
    assert.equal((await client.getPrompt("system", { env: "staging" })).version, 4);
    assert.equal((await client.getPrompt("system")).version, 3);
    client.clearCache("system");
    assert.equal((await client.getPrompt("system")).version, 5);
    client.clearCache();
    assert.equal((await client.getPrompt("system")).version, 6);
  });

  it("retains recently accessed entries while limiting cache size", async () => {
    let reads = 0;
    const client = new Folio({
      ...base,
      maxCacheEntries: 2,
      fetch: async () => jsonResponse({ ...valid, key: undefined, version: ++reads }),
    });
    for (const key of ["a", "b", "a", "c", "a"]) await client.get(key);
    assert.equal(reads, 3);
    assert.equal((await client.getPrompt("b")).version, 4);
  });

  it("coalesces concurrent reads and prevents a delayed response from undoing clearCache", async () => {
    let resolve!: (response: Response) => void;
    const delayed = new Promise<Response>((done) => {
      resolve = done;
    });
    let reads = 0;
    const client = new Folio({
      ...base,
      fetch: async () => (++reads === 1 ? delayed : jsonResponse({ ...valid, version: 3 })),
    });
    const initial = Promise.all([client.get("system"), client.getPrompt("system")]);
    assert.equal(reads, 1);
    client.clearCache("system");
    assert.equal((await client.getPrompt("system")).version, 3);
    resolve(jsonResponse(valid));
    const [content, old] = await initial;
    assert.equal(content, "First");
    assert.equal(old.version, 1);
    assert.equal((await client.getPrompt("system")).version, 3);
    assert.equal(reads, 2);
  });

  it("bypasses pending and completed entries with zero TTL", async () => {
    let reads = 0;
    const client = new Folio({
      ...base,
      cacheTtlMs: 0,
      fetch: async (_, init) => {
        reads++;
        assert.equal(init?.cache, "no-store");
        assert.equal(init?.redirect, "error");
        return jsonResponse(valid);
      },
    });
    await Promise.all([client.get("system"), client.get("system")]);
    await client.get("system");
    assert.equal(reads, 3);
  });

  it("never caches failed requests or invalid responses, including mismatched identity", async () => {
    const queue = [
      new Response("private detail", { status: 503 }),
      new Response("private error"),
      ...[
        null,
        {},
        { ...valid, key: "another" },
        { ...valid, env: "staging" },
        { ...valid, version: 0 },
        { ...valid, version: 1.5 },
        { ...valid, version: undefined },
        { ...valid, content: "" },
        { ...valid, content: 2 },
      ].map((x) => jsonResponse(x)),
    ];
    const client = new Folio({ ...base, fetch: async () => queue.shift() ?? jsonResponse(valid) });
    for (let i = queue.length; i > 0; i--) {
      await assert.rejects(() => client.get("system"), /503|unexpected payload/);
    }
    assert.equal(await client.get("system"), "First");
  });

  it("drops cached prompts when the server rejects a credential", async () => {
    let active = true;
    const client = new Folio({
      ...base,
      fetch: async () => (active ? jsonResponse(valid) : new Response(null, { status: 401 })),
    });
    await client.get("system");
    active = false;
    await assert.rejects(() => client.get("other"), /401/);
    await assert.rejects(() => client.get("system"), /401/);
  });

  it("deadlines cover slow fetches and response bodies, with recovery after timeouts", async () => {
    let signal: AbortSignal | null | undefined;
    let reads = 0;
    const client = new Folio({
      ...base,
      timeoutMs: 25,
      fetch: async (_, init) => {
        signal = init?.signal;
        if (++reads === 1) return new Promise<Response>(() => {});
        if (reads === 2) return new Response(new ReadableStream<Uint8Array>());
        return jsonResponse(valid);
      },
    });
    for (let i = 0; i < 2; i++) {
      await assert.rejects(() => client.get("system"), /timed out/);
      assert.equal(signal?.aborted, true);
    }
    assert.equal(await client.get("system"), "First");
  });

  it("rejects invalid options and malformed requests before network access", async () => {
    for (const opts of [
      { maxCacheEntries: 0 },
      { cacheTtlMs: -1 },
      { timeoutMs: Infinity },
      { baseUrl: "file:///tmp/file" },
      { apiKey: " " },
    ]) {
      assert.throws(() => new Folio({ ...base, ...opts }), TypeError);
    }
    const client = new Folio({ ...base, fetch: async () => assert.fail("no fetch expected") });
    await assert.rejects(() => client.get("../other"), /prompt key/);
    await assert.rejects(() => client.get("system", { env: "dev" as never }), /environment/);
    await assert.rejects(() => client.get("system", { env: null as never }), /environment/);
  });
});
