// Only allocate disposable databases. Never inherit an application connection.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";

const mode = process.argv[2];
assert(["all", "integration", "recovery", "e2e", "accessibility"].includes(mode));
const requested = process.env.FOLIO_TEST_DATABASE_URL;
const container = process.env.FOLIO_TEST_CONTAINER;
const adminURL = new URL(requested || "about:blank");
assert(
  ["postgresql:", "postgres:"].includes(adminURL.protocol) &&
    ["127.0.0.1", "localhost"].includes(adminURL.hostname) &&
    !adminURL.search &&
    adminURL.pathname === "/folio" &&
    adminURL.username === "folio",
  "Use an isolated local postgres:16 instance. See docs/OPERATIONS.md for FOLIO_TEST_DATABASE_URL.",
);
const admin = new pg.Client({ connectionString: requested });
const dbs = [];
const all = mode === "all";
const run = (command, args, env) => execFileSync(command, args, { env, stdio: "inherit", timeout: 120000 });
async function allocate() {
  const name = "folio_test_" + randomUUID().replaceAll("-", "");
  await admin.query("CREATE DATABASE " + name);
  dbs.push(name);
  const url = new URL(requested);
  url.pathname = "/" + name;
  const env = {
    ...process.env,
    DATABASE_URL: url.href,
    DIRECT_URL: url.href,
    AUTH_SECRET: randomUUID(),
    NEXT_TELEMETRY_DISABLED: "1",
  };
  delete env.VERCEL;
  delete env.FOLIO_ORIGIN;
  const prisma = (...args) => run("node_modules/.bin/prisma", ["db", ...args], env);
  return { env, name, prisma };
}
async function withDB(job, upgrade = false) {
  const fixture = await allocate();
  const pool = new pg.Pool({ connectionString: fixture.env.DATABASE_URL });
  try {
    if (upgrade) {
      fixture.prisma(
        "migrate",
        "--to",
        "3045ad0db7b18fb75e4c92be611ad3ceaf79ffb68eb141adeea1a4ddf0cffc6e",
        "--yes",
      );
      await pool.query(readFileSync("tests/upgrade.sql", "utf8"));
    }
    fixture.prisma("migrate", "--yes");
    fixture.prisma("verify", "--strict");
    await job(fixture, pool);
  } finally {
    await pool.end();
  }
}
async function serve(fixture, job) {
  const portServer = createServer();
  portServer.listen(0, "127.0.0.1");
  await once(portServer, "listening");
  const port = portServer.address().port;
  await new Promise((r) => portServer.close(r));
  const base = "http://127.0.0.1:" + port;
  const env = { ...fixture.env, FOLIO_BASE_URL: base, FOLIO_ORIGIN: base };
  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    { env, stdio: "inherit" },
  );
  try {
    for (let i = 0; i < 120; i++) {
      assert.equal(server.exitCode, null, "Next server failed to start");
      if (
        await fetch(base + "/api/live", { signal: AbortSignal.timeout(1000) })
          .then((r) => r.ok)
          .catch(() => false)
      )
        break;
      await delay(100);
    }
    assert.equal((await fetch(base + "/api/health")).status, 200, "database readiness");
    return await job(base, env);
  } finally {
    if (server.exitCode === null && !server.signalCode) {
      const closed = once(server, "exit");
      server.kill();
      await Promise.race([closed, delay(5000, undefined, { ref: false })]);
      if (server.exitCode === null && !server.signalCode) {
        server.kill("SIGKILL");
        await closed;
      }
    }
  }
}

async function recovery(db, pool) {
  db.prisma("migrate", "--yes");
  assert.deepEqual(
    (await pool.query('SELECT version,"previousVersion" FROM "DeploymentHistory" ORDER BY seq')).rows,
    [
      { version: 1, previousVersion: null },
      { version: 3, previousVersion: 1 },
    ],
  );
  const credentials = {
    name: "Restore tester",
    email: "restore@example.test",
    password: randomUUID(),
  };
  let key;
  await serve(db, async (base) => {
    const setup = await fetch(base + "/api/auth/setup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(credentials),
    });
    assert.equal(setup.status, 201);
    const headers = {
      cookie: setup.headers.get("set-cookie").split(";")[0],
      "content-type": "application/json",
    };
    const issue = await fetch(base + "/api/api-keys", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "restore" }),
    });
    key = (await issue.json()).key.secret;
    for (const [env, status] of [
      ["staging", 400],
      ["production", 200],
    ]) {
      const r = await fetch(base + "/api/prompts/legacy/rollback", {
        method: "POST",
        headers,
        body: JSON.stringify({ env }),
      });
      assert.equal(r.status, status);
    }
  });
  async function validate(base) {
    for (const [env, version] of [
      ["production", 1],
      ["staging", 2],
    ]) {
      const result = await fetch(base + "/api/v1/prompts/legacy?env=" + env, {
        headers: { authorization: "Bearer " + key },
      });
      assert.deepEqual(await result.json(), {
        key: "legacy",
        content: "revision " + version,
        version,
        env,
      });
    }
  }
  await serve(db, validate);
  const copy = await allocate();
  copy.env.AUTH_SECRET = db.env.AUTH_SECRET;
  function pgTool(tool, name, flags, input) {
    const commands = [tool, "-U", "folio", "-d", name, ...flags];
    if (container) {
      assert(/^[a-zA-Z0-9_.-]+$/.test(container));
      commands.unshift("docker", "exec", "-i", container);
    }
    return execFileSync(commands.shift(), commands, {
      input,
      timeout: 30000,
      env: {
        ...process.env,
        PGHOST: adminURL.hostname,
        PGPORT: adminURL.port || "5432",
        PGPASSWORD: decodeURIComponent(adminURL.password),
      },
    });
  }
  const dump = pgTool("pg_dump", db.name, ["--no-owner", "--no-privileges", "-Fc"]);
  pgTool("pg_restore", copy.name, ["--exit-on-error", "--no-owner", "--no-privileges"], dump);
  copy.prisma("verify", "--strict");
  await serve(copy, validate);
  await serve(db, async (base) => {
    await pool.query('ALTER TABLE "DeploymentHistory" RENAME TO broken');
    const failure = await fetch(base + "/api/health");
    assert.equal(failure.status, 503);
    assert.deepEqual(await failure.json(), { ok: false, service: "folio" });
    assert.equal((await fetch(base + "/api/live")).status, 200);
    await pool.query('ALTER TABLE broken RENAME TO "DeploymentHistory"');
    await validate(base);
  });
  console.log("Upgrade, replay, nonconsecutive rollback, server restart and pg_dump restore passed");
}

await admin.connect();
try {
  if (all || mode === "integration") {
    const { checkIdentity } = await import("./identity.mjs");
    const { checkRegistry } = await import("./registry.mjs");
    await withDB((db) => run("node_modules/.bin/tsx", ["--test", "tests/storage.integration.ts"], db.env));
    await withDB((db, pool) => serve(db, (base) => checkIdentity(base, pool)));
    await withDB((db, pool) => serve(db, (base) => serve(db, (peer) => checkRegistry(base, pool, peer))));
  }
  if (all || mode === "recovery") await withDB(recovery, true);
  if (all || mode === "e2e" || mode === "accessibility") {
    for (const suite of all ? ["e2e", "accessibility"] : [mode]) {
      await withDB((db) =>
        serve(db, (_, env) => run("node_modules/.bin/playwright", ["test", suite + ".spec.ts"], env)),
      );
    }
  }
} finally {
  try {
    for (const name of dbs) await admin.query("DROP DATABASE " + name + " WITH (FORCE)");
  } finally {
    await admin.end();
  }
}
