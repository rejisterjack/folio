import assert from "node:assert/strict";

// Run only against the fresh local database allocated by the verification harness.
export async function checkIdentity(baseUrl, pool) {
  const { origin, hostname } = new URL(baseUrl);
  assert(["127.0.0.1", "localhost", "[::1]"].includes(hostname));
  async function countUsers() {
    return (await pool.query('SELECT id FROM "User"')).rowCount;
  }
  assert.equal(await countUsers(), 0, "identity fixture needs an empty registry");
  const request = async (path, expected, options = {}) => {
    const { cookie, bearer, body, method = body === undefined ? "GET" : "POST", headers } = options;
    const response = await fetch(origin + "/api/" + path, {
      signal: AbortSignal.timeout(10000),
      redirect: "error",
      method,
      headers: {
        origin,
        "content-type": "application/json",
        ...(cookie && { cookie }),
        ...(bearer && { authorization: "Bearer " + bearer }),
        ...headers,
      },
      body: JSON.stringify(body),
    });
    assert([expected].flat().includes(response.status), method + " " + path + " returned " + response.status);
    assert.ok(response.headers.get("x-request-id"));
    assert.match(response.headers.get("cache-control"), /no-store/);
    const setCookie = response.headers.get("set-cookie");
    const value = await response.json();
    return { value, setCookie, cookie: setCookie?.split(";")[0], status: response.status };
  };
  const password = "fixture-identity-only";
  const admins = ["alice", "bob"].map((name) => ({ name, email: name + "@example.org", password }));
  await request("auth/setup", 403, { body: admins[0], headers: { origin: "https://outside.example.org" } });
  await request("auth/setup", 415, { body: admins[0], headers: { "content-type": "text/plain" } });
  await request("auth/me", 401, { cookie: "folio_session=%ZZ" });
  const created = await Promise.all(admins.map((body) => request("auth/setup", [201, 409], { body })));
  assert.deepEqual(created.map((r) => r.status).sort(), [201, 409]);
  assert.equal(await countUsers(), 1);
  const first = created.find((r) => r.status === 201);
  const admin = first.value.user;
  const cookie = first.cookie;
  assert.equal(admin.role, "admin");
  assert.match(first.setCookie, /HttpOnly/);
  assert.match(first.setCookie, /SameSite=Lax/);
  assert.match(first.setCookie, /Secure/);
  assert(!("passwordHash" in admin));

  const memberData = { name: "reader", password, email: "reader@example.org" };
  const member = (await request("users", 201, { cookie, body: memberData })).value.user;
  assert.equal(member.role, "member");
  await request("users", 409, { cookie, body: memberData });
  await request("users", 403, {
    cookie,
    body: memberData,
    headers: { origin: "https://outside.example.org" },
  });
  await request("users/" + admin.id, 400, { cookie, method: "DELETE" });
  const reader = (await request("auth/login", 200, { body: memberData })).cookie;
  await request("auth/me", 200, { cookie: reader });
  await request("users", 403, { cookie: reader, body: admins[0] });
  await request("api-keys", 403, { cookie: reader });
  await request("api-keys", 403, { cookie: reader, body: { name: "forbidden" } });
  await request("users/" + member.id, 200, { cookie, method: "DELETE" });
  await request("auth/me", 401, { cookie: reader });

  // Force the audit insert to fail after key creation, then verify the whole transaction rolled back.
  await pool.query(`ALTER TABLE "AuditEvent" ADD CONSTRAINT fixture_audit_failure
    CHECK ("action" <> 'api_key.created') NOT VALID`);
  try {
    const failed = await request("api-keys", 500, { cookie, body: { name: "rolled back" } });
    assert.deepEqual(failed.value, { error: "Internal error" });
    assert.equal((await request("api-keys", 200, { cookie })).value.keys.length, 0);
  } finally {
    await pool.query('ALTER TABLE "AuditEvent" DROP CONSTRAINT fixture_audit_failure');
  }
  const key = (await request("api-keys", 201, { cookie, body: { name: "agent" } })).value.key;
  assert.match(key.secret, /^fo_[\w-]{43}$/);
  const listed = (await request("api-keys", 200, { cookie })).value.keys[0];
  assert.equal(listed.prefix, key.prefix);
  assert(!("secret" in listed || "keyHash" in listed));
  await request("v1/prompts/missing", 404, { bearer: key.secret });
  await request("v1/prompts/missing", 401, { cookie });
  await request("api-keys", 401, { bearer: key.secret });
  await request("api-keys/" + key.id, 403, {
    cookie,
    method: "DELETE",
    headers: { "sec-fetch-site": "cross-site" },
  });
  await Promise.all([1, 2].map(() => request("api-keys/" + key.id, 200, { cookie, method: "DELETE" })));
  await request("v1/prompts/missing", 401, { bearer: key.secret });
  const audit = (await pool.query('SELECT * FROM "AuditEvent"')).rows;
  const actions = audit.map((e) => e.action);
  for (const action of [
    "team.initialized",
    "team.created",
    "team.removed",
    "api_key.created",
    "api_key.revoked",
  ]) {
    assert.equal(actions.filter((v) => v === action).length, 1);
  }
  for (const unsafe of [key.secret, password, "passwordHash", "keyHash"]) {
    assert(!JSON.stringify(audit).includes(unsafe));
  }

  const peerData = { email: "peer@example.org", password, name: "peer", role: "admin" };
  const peer = (await request("users", 201, { cookie, body: peerData })).value.user;
  const peerCookie = (await request("auth/login", 200, { body: peerData })).cookie;
  const results = await Promise.all([
    request("users/" + peer.id, [200, 401, 403], { cookie, method: "DELETE" }),
    request("users/" + admin.id, [200, 401, 403], { cookie: peerCookie, method: "DELETE" }),
  ]);
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(await countUsers(), 1);
  const survivor = results[0].status === 200 ? admin : peer;
  const remaining = results[0].status === 200 ? cookie : peerCookie;
  const logout = await request("auth/logout", 200, { cookie: remaining, method: "POST" });
  assert.match(logout.setCookie, /Max-Age=0/);
  await request("auth/me", 401, { cookie: remaining });
  const session = await request("auth/login", 200, { body: { email: survivor.email, password } });
  await pool.query('UPDATE "Session" SET "expiresAt" = now() - interval \'1 minute\' WHERE "userId" = $1', [
    survivor.id,
  ]);
  await request("auth/me", 401, { cookie: session.cookie });

  const denied = { email: "invalid@example.org", password };
  for (let i = 0; i < 10; i++) await request("auth/login", 401, { body: denied });
  await request("auth/login", 429, { body: denied });
  await pool.query('UPDATE "RateWindow" SET "expiresAt" = now() - interval \'1 minute\'');
  await request("auth/login", 401, { body: denied });
  console.log(
    "Identity setup race, roles, session lifecycle, audit atomicity, key revocation, write protections and throttling passed",
  );
}
