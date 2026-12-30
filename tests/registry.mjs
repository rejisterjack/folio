import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

async function packedClient() {
  const dir = mkdtempSync(join(tmpdir(), "folio-consumer-"));
  try {
    const [pack] = JSON.parse(
      execFileSync("npm", ["pack", "-w", "@rejisterjack/folio", "--json", "--pack-destination", dir], {
        encoding: "utf8",
      }),
    );
    for (const entry of ["dist/index.js", "dist/index.d.ts", "package.json"])
      assert(pack.files.some((f) => f.path === entry));
    assert(!pack.files.some((f) => /test|\.env/.test(f.path)));
    writeFileSync(join(dir, "package.json"), '{"private":true,"type":"module"}');
    execFileSync(
      "npm",
      ["install", "--offline", "--no-audit", "--no-fund", "--ignore-scripts", "./" + pack.filename],
      { cwd: dir },
    );
    writeFileSync(
      join(dir, "consumer.mts"),
      `
      import { Folio } from '@rejisterjack/folio';
      export function client(baseUrl:string,apiKey:string,cacheTtlMs?:number) {
        return new Folio({baseUrl,apiKey,cacheTtlMs});
      }`,
    );
    execFileSync(
      resolve("node_modules/.bin/tsc"),
      ["consumer.mts", "--strict", "--target", "ES2022", "--module", "nodenext", "--skipLibCheck"],
      { cwd: dir, stdio: "inherit" },
    );
    const { client } = await import(pathToFileURL(join(dir, "consumer.mjs")).href);
    console.log("Verified packed TypeScript consumer", pack.version);
    return client;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function checkRegistry(base, pool, peer) {
  const makeClient = await packedClient();
  const email = "author@example.test";
  let cookie = "";
  async function send(path, data, expected = 200, method = data ? "POST" : "GET", origin = base) {
    const r = await fetch(origin + "/api/" + path, {
      method,
      headers: { cookie, origin, "content-type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(10000),
    });
    const result = await r.json();
    assert(
      [expected].flat().includes(r.status),
      method + " " + path + " returned " + r.status + " " + (result.error || ""),
    );
    assert.match(r.headers.get("cache-control"), /no-store/);
    if (r.headers.has("set-cookie")) cookie = r.headers.get("set-cookie").split(";")[0];
    return { status: r.status, ...result };
  }
  await send("auth/setup", { name: "Author", email, password: randomUUID() }, 201);
  const { key } = await send("api-keys", { name: "agent" }, 201);
  const fresh = makeClient(peer, key.secret, 0),
    cached = makeClient(base, key.secret);
  await send("prompts", { key: "summary", name: "Summary" }, 201);
  await send("prompts", { key: "summary", name: "Duplicated" }, 409);
  const path = "prompts/summary/";
  const publish = (version, env = "production", options = {}, expected = 201, origin = base) =>
    send(path + "deployments", { env, version, ...options }, expected, "POST", origin);
  await assert.rejects(fresh.get("summary"), /404/);
  await send(path + "versions", { content: "missing message" }, 400);
  for (const i of [1, 2, 3]) {
    const { version } = await send(
      path + "versions",
      {
        content: "Summary\nStyle " + i,
        message: "revision " + i,
        expectedVersion: i - 1,
      },
      201,
    );
    assert.equal(version.version, i);
  }
  assert.equal((await send(path + "versions/3")).version.authorEmail, email);
  const diff = await send(path + "diff?from=1&to=3&page=1");
  assert.equal(diff.added, 1);
  assert.equal(diff.removed, 1);
  assert(diff.lines.some((l) => l.left === "Style 1"));
  await send(path + "diff?from=0&to=1", undefined, 400);
  const { deployment: first } = await publish(1);
  await publish(2, "staging");
  await publish(2, "development");
  assert.equal(await cached.get("summary"), "Summary\nStyle 1");
  assert.deepEqual(await fresh.getPrompt("summary", { env: "staging" }), {
    content: "Summary\nStyle 2",
    env: "staging",
    version: 2,
  });
  await publish(3);
  assert.equal((await fresh.getPrompt("summary")).version, 3);
  assert.equal(await cached.get("summary"), "Summary\nStyle 1");
  cached.clearCache("summary", { env: "production" });
  assert.equal(await cached.get("summary"), "Summary\nStyle 3");
  const rollback = await send(path + "rollback", { env: "production" });
  assert.equal(rollback.deployment.version, 1);
  assert.equal((await fresh.getPrompt("summary")).version, 1);
  assert.equal((await fresh.getPrompt("summary", { env: "staging" })).version, 2);
  await publish(2, "production", { expectedVersion: 1, expectedRevision: first.revision }, 409);
  const { deployments, history } = await send(path + "deployments");
  assert.equal(deployments.length, 3);
  assert.equal(history[0].action, "rollback");
  assert.equal(history[0].previousVersion, 3);
  await send(path + "rollback", { env: "production", version: 2 });
  const writes = await Promise.all(
    [1, 3].map((v) => publish(v, "production", { expectedVersion: 2 }, [201, 409], v === 1 ? base : peer)),
  );
  assert.deepEqual(writes.map((w) => w.status).sort(), [201, 409]);
  const winner = writes.find((w) => w.status === 201).deployment;
  assert.equal((await fresh.getPrompt("summary")).version, winner.version);
  const started = performance.now();
  // Read across two origins while alternating the production pointer. Every
  // observed revision must match the newest historical entry in that response.
  async function checkSnapshot() {
    const { deployments, history } = await send(path + "deployments", undefined, 200, "GET", peer);
    for (const head of deployments) {
      const latest = history.find((change) => change.env === head.env);
      assert.equal(head.revision, latest.id);
      assert.equal(head.version, latest.version);
      assert.equal(head.previousVersion, latest.previousVersion);
    }
  }
  for (let i = 0; i < 10; i++) {
    await Promise.all([publish(i % 2 === 0 ? 2 : winner.version), checkSnapshot(), checkSnapshot()]);
  }
  await checkSnapshot();
  console.log("10 promotions and 21 cross-instance snapshots (ms)", Math.round(performance.now() - started));
  const drafts = await Promise.all(
    ["a", "b"].map((content) =>
      send(
        path + "versions",
        { content, message: "edit", expectedVersion: 3 },
        [201, 409],
        "POST",
        content === "a" ? base : peer,
      ),
    ),
  );
  assert.deepEqual(drafts.map((w) => w.status).sort(), [201, 409]);
  const versions = await Promise.all(
    ["c", "d"].map((content) => send(path + "versions", { content, message: "append" }, 201)),
  );
  assert.deepEqual(versions.map((w) => w.version.version).sort(), [5, 6]);
  const { events } = await send("audit?prompt=summary");
  assert(events.every((e) => e.actorEmail === email && Date.parse(e.createdAt)));
  assert(
    events.some(
      (e) =>
        e.action === "prompt.rolled_back" &&
        e.before.version === 3 &&
        e.after.version === 1 &&
        e.after.message,
    ),
  );
  assert.equal((await send("audit?prompt=summary&offset=1")).events[0].id, events[1].id);
  await send("audit?offset=-1", undefined, 400);
  assert(!JSON.stringify(events).includes(key.secret));
  // Force failure at the final write in a real deployment transaction.
  await pool.query(
    `ALTER TABLE "AuditEvent" ADD CONSTRAINT reject_test CHECK (action <> 'prompt.deployed') NOT VALID`,
  );
  const before = await send(path + "deployments");
  try {
    await publish(4, "development", {}, 500);
  } finally {
    await pool.query('ALTER TABLE "AuditEvent" DROP CONSTRAINT reject_test');
  }
  assert.deepEqual(await send(path + "deployments"), before);
  await send("api-keys/" + key.id, undefined, 200, "DELETE");
  await assert.rejects(fresh.get("summary"), /401/);
  cached.clearCache();
  await assert.rejects(cached.get("summary"), /401/);
  console.log("HTTP registry, transaction rollback, concurrency, history, SDK cache and revocation passed");
}
