import assert from "node:assert/strict";
import { test } from "node:test";
import { readBearer, readSessionToken, sessionCookie, SESSION_MAX_AGE } from "./cookies";
import { assertSameOrigin, handle, HttpError, json, readJson } from "./http";
import { authSecret, generateApiKey, hashPassword, hashToken, randomToken, verifyPassword } from "./secrets";
import {
  parseContent,
  parseEmail,
  parseExpectedVersion,
  parseMessage,
  parseName,
  parseOptionalVersionNumber,
  parseRole,
  parseVersionNumber,
} from "./validate";

const origin = "https://registry.example";
const request = (headers: Record<string, string>, body?: BodyInit) =>
  new Request(origin + "/api/auth/setup", { method: "POST", headers, body });

test("reject cross-origin browser writes and ignore user-controlled forwarding headers", (t) => {
  const saved = process.env.FOLIO_ORIGIN;
  t.after(() => {
    if (saved === undefined) delete process.env.FOLIO_ORIGIN;
    else process.env.FOLIO_ORIGIN = saved;
  });
  delete process.env.FOLIO_ORIGIN;
  assertSameOrigin(request({ origin, "sec-fetch-site": "same-origin" }));
  assertSameOrigin(request({}));
  assert.throws(() => assertSameOrigin(request({ "sec-fetch-site": "cross-site" })), { status: 403 });
  assert.throws(() => assertSameOrigin(request({ origin: "null" })), { status: 403 });
  assert.throws(
    () => assertSameOrigin(request({ origin: "https://other.example", "x-forwarded-host": "other.example" })),
    { status: 403 },
  );
  process.env.FOLIO_ORIGIN = "https://external.example";
  assertSameOrigin(request({ origin: "https://external.example" }));
  assert.throws(() => assertSameOrigin(request({ origin })), { status: 403 });
});

test("bound JSON bodies and reject invalid media, UTF-8 and malformed JSON", async () => {
  const headers = { "content-type": "application/json; charset=UTF-8" };
  await assert.rejects(readJson(request({}, "{}")), { status: 415 });
  await assert.rejects(readJson(request(headers, "{")), { status: 400 });
  await assert.rejects(readJson(request(headers, new Uint8Array([34, 255, 34]))), { status: 400 });
  await assert.rejects(readJson(request(headers, " ".repeat(1_250_001))), { status: 413 });
  const content = "😄".repeat(100_000);
  const input = { content };
  assert.deepEqual(await readJson(request(headers, JSON.stringify(input))), input);
});

test("internal failures and logs stay generic, with a request ID and no cache", async (t) => {
  const errorLog = t.mock.method(console, "error", () => {});
  const response = await handle(async () => {
    throw new Error("private-test-value");
  });
  assert.equal(response.status, 500);
  assert.match(response.headers.get("cache-control")!, /no-store/);
  const requestId = response.headers.get("x-request-id");
  assert.ok(requestId);
  assert.deepEqual(await response.json(), { error: "Internal error" });
  const logged = errorLog.mock.calls[0]!.arguments[0];
  assert.equal(JSON.parse(logged).requestId, requestId);
  assert.ok(!logged.includes("private-test-value"));
  const limited = await handle(async () => {
    throw new HttpError(429, "Try later");
  });
  assert.equal(limited.headers.get("retry-after"), "60");
  assert.equal(json({}).headers.get("x-content-type-options"), "nosniff");
});

test("cookie and bearer credentials are read independently and malformed cookies fail closed", () => {
  const token = randomToken();
  const cookie = sessionCookie(token);
  assert.ok(cookie.includes("HttpOnly") && cookie.includes("SameSite=Lax"));
  assert.ok(cookie.includes("Max-Age=" + SESSION_MAX_AGE));
  assert.match(sessionCookie("", 0), /Max-Age=0/);
  const req = request({ cookie: "test=other; " + cookie, authorization: "bEaReR fo_test" });
  assert.equal(readSessionToken(req), token);
  assert.equal(readBearer(req), "fo_test");
  assert.equal(readSessionToken(request({ cookie: "folio_session=%zz" })), null);
  assert.equal(readSessionToken(request({ cookie: "folio_session=" })), null);
  assert.equal(readBearer(request({ authorization: "Basic abc" })), null);
});

test("key hashes validate without exposing the full secret in a prefix", (t) => {
  const saved = process.env.AUTH_SECRET;
  t.after(() => {
    if (saved === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = saved;
  });
  process.env.AUTH_SECRET = "test-only-independent-secret";
  const key = generateApiKey();
  assert.match(key.secret, /^fo_[\w-]{43}$/);
  assert.equal(key.prefix, key.secret.slice(0, 11));
  assert.equal(hashToken(key.secret), key.keyHash);
  assert.notEqual(generateApiKey().secret, key.secret);
  process.env.AUTH_SECRET = "another-independent-secret";
  assert.notEqual(hashToken(key.secret), key.keyHash);
});

test("password hashes use distinct salts and accept only matching passwords", async () => {
  const pw = "fixture-only passphrase";
  const stored = await hashPassword(pw);
  assert.notEqual(await hashPassword(pw), stored);
  assert.equal(await verifyPassword(pw, stored), true);
  assert.equal(await verifyPassword("wrong password", stored), false);
  assert.equal(await verifyPassword(pw, "malformed"), false);
});

test("validate identities, prompt metadata and version preconditions before SQL", () => {
  assert.equal(parseEmail("  ADMIN@example.org "), "admin@example.org");
  assert.equal(parseRole(undefined), "member");
  assert.throws(() => parseRole("owner"), { status: 400 });
  assert.throws(() => parseEmail("admin@one@two.org"), { status: 400 });
  assert.throws(() => parseName("Ada\0"), { status: 400 });
  assert.throws(() => parseContent("bad\ud800"), { status: 400 });
  assert.throws(() => parseContent("bad\0"), { status: 400 });
  assert.equal(parseContent("  valid prompt\n"), "  valid prompt\n");
  assert.equal(parseMessage("  fix typo "), "fix typo");
  for (const bad of [undefined, null, "  ", "x".repeat(501)]) {
    assert.throws(() => parseMessage(bad), { status: 400 });
  }
  assert.equal(parseOptionalVersionNumber(undefined), undefined);
  for (const invalid of [null, ""]) assert.throws(() => parseOptionalVersionNumber(invalid), { status: 400 });
  assert.equal(parseExpectedVersion(0), 0);
  assert.equal(parseExpectedVersion(undefined), undefined);
  assert.equal(parseVersionNumber(2_147_483_647), 2_147_483_647);
  assert.throws(() => parseVersionNumber(0), { status: 400 });
  for (const bad of [null, "1", -1, 1.1, 2_147_483_648]) {
    assert.throws(() => parseExpectedVersion(bad), { status: 400 });
  }
});

test("reject missing, blank and example signing secrets", (t) => {
  const saved = process.env.AUTH_SECRET;
  t.after(() => {
    if (saved === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = saved;
  });
  delete process.env.AUTH_SECRET;
  assert.throws(authSecret, /AUTH_SECRET/);
  for (const bad of ["short", " ".repeat(32), "replace-with-a-long-random-string"]) {
    process.env.AUTH_SECRET = bad;
    assert.throws(authSecret, /AUTH_SECRET/);
  }
  process.env.AUTH_SECRET = randomToken();
  assert.equal(authSecret(), process.env.AUTH_SECRET);
});
