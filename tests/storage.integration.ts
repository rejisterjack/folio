// Run through tests/verify.mjs so these writes only reach a newly migrated fixture.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { db } from "@/prisma/db";
import { requireAdmin, requireApiKey, type Actor } from "@/lib/actors";
import { createApiKey, listApiKeys, revokeApiKey } from "@/lib/api-keys";
import { listAudit } from "@/lib/audit";
import { login, logout, setupAccount, userCount } from "@/lib/auth";
import { consumeWindow } from "@/lib/auth-limits";
import { createTeammate, deleteTeammate, listTeam } from "@/lib/team";
import {
  createPrompt,
  createVersion,
  deploy,
  deploymentOptions,
  getDeployedContent,
  getDeploymentState,
  getPrompt,
  getVersion,
  listPrompts,
  listVersions,
  listVersionSummaries,
  rollback,
} from "@/lib/prompts";

const fixture = new URL(process.env.DATABASE_URL!);
assert(["127.0.0.1", "localhost"].includes(fixture.hostname));
assert(!fixture.search && /^\/folio_test_[a-f0-9]{32}$/.test(fixture.pathname));
let owner: Actor;

before(async () => {
  assert.equal(await userCount(), 0);
  const account = { email: "owner@example.test", password: "fixture-only", name: "Owner" };
  owner = (await setupAccount(account)).actor;
  await assert.rejects(setupAccount(account), { status: 409 });
});
after(() => db.close());

test("removing an author preserves deployments and invalidates every credential", async () => {
  const account = {
    email: "author@example.test",
    password: "fixture-only",
    name: "Author",
    role: "admin",
  } as const;
  const author = await createTeammate(owner, account);
  const { token } = await login(account);
  const request = new Request("http://localhost/api/api-keys", {
    method: "POST",
    headers: { cookie: `folio_session=${token}` },
  });
  assert.deepEqual(await requireAdmin(request), author);
  const retired = await createApiKey(author, "retired");
  const active = await createApiKey(author, "active");
  await revokeApiKey(author, retired.id);
  const bearer = new Request("http://localhost/api/v1/prompts/example", {
    headers: { authorization: "Bearer " + active.secret },
  });
  await requireApiKey(bearer);

  const key = "example";
  const prompt = await createPrompt(author, { key, name: "Example", description: "" });
  assert.equal((await getPrompt(key)).id, prompt.id);
  assert.deepEqual(
    (await listPrompts()).map((row) => row.key),
    [key],
  );
  for (const i of [1, 2, 3]) {
    await createVersion(author, key, {
      content: "revision " + i,
      message: "save " + i,
      expectedVersion: i - 1,
    });
  }
  await deploy(author, key, "production", 1, deploymentOptions({ expectedVersion: 0 }));
  await deploy(author, key, "staging", 2);
  const head = await deploy(author, key, "production", 3);

  await deleteTeammate(owner, author.id);
  await assert.rejects(requireAdmin(request), { status: 401 });
  await assert.rejects(requireApiKey(bearer), { status: 401 });
  await assert.rejects(createApiKey(author, "stale actor"), { status: 403 });
  await assert.rejects(login(account), { status: 401 });
  assert.deepEqual(await listApiKeys(), []);
  assert.deepEqual(
    (await listTeam()).map((user) => user.id),
    [owner.id],
  );
  await logout(token);
  const events = await listAudit();
  const removed = events.find((event) => event.action === "team.removed");
  assert.deepEqual(removed?.before, { ...author, revokedKeyIds: [active.id] });
  for (const secret of [active.secret, retired.secret, account.password, token]) {
    assert(!JSON.stringify(events).includes(secret));
  }
  assert.equal((await getVersion(key, 3)).authorId, null);
  const summaries = await listVersionSummaries(key);
  assert(summaries.every((version) => !("content" in version) && version.authorEmail === null));
  assert.deepEqual(
    (await listVersions(key)).map((v) => v.version),
    [3, 2, 1],
  );
  assert.equal((await getDeployedContent(key, "production")).content, "revision 3");
  const restored = await rollback(owner, key, "production", undefined, { expectedRevision: head.revision });
  assert.equal(restored.version, 1);
  await assert.rejects(rollback(owner, key, "production", undefined, { expectedRevision: head.revision }), {
    status: 409,
  });
  assert.equal((await getDeployedContent(key, "staging")).version, 2);
  const { history } = await getDeploymentState(key, 2);
  assert.deepEqual(
    history.map((entry) => [entry.version, entry.actorEmail]),
    [
      [1, owner.email],
      [3, author.email],
    ],
  );
  const changes = await listAudit(key);
  assert.equal(changes.filter((event) => event.action === "prompt.rolled_back").length, 1);
});

test("simultaneous sign-ins share one email budget independently of other identities", async () => {
  const results = await Promise.allSettled(
    Array.from({ length: 16 }, () => consumeWindow("email", "limited@example.test")),
  );
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 10);
  for (const result of results) if (result.status === "rejected") assert.equal(result.reason.status, 429);
  await consumeWindow("email", "another@example.test");
  const rows = await db.orm.public.RateWindow.all();
  assert(rows.every((row) => !row.bucket.includes("@example.test")));
});
