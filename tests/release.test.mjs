import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const check = (script, env, args = []) =>
  spawnSync(process.execPath, ["scripts/check-" + script + ".mjs", ...args], { env }).status;
test("Vercel only builds main", () => {
  for (const ref of ["main", "dev", "refs/tags/main", "", undefined])
    assert.equal(check("deploy", { VERCEL_GIT_COMMIT_REF: ref }), ref === "main" ? 1 : 0);
  for (const flags of [{ GITHUB_REF: "refs/tags/main" }, { VERCEL_GIT_PULL_REQUEST_ID: "35" }])
    assert.equal(check("deploy", { VERCEL_GIT_COMMIT_REF: "main", ...flags }), 0);
});
test("release requires exact SDK version and same main commit", () => {
  const subject = "release: sdk-v" + JSON.parse(readFileSync("packages/sdk/package.json", "utf8")).version;
  for (const message of [subject, subject + "\n\nbody", "ordinary change"])
    assert.equal(check("release", { RELEASE_MESSAGE: message }), 0);
  for (const message of ["release: sdk-v0.0.0", subject + " extra"])
    assert.notEqual(check("release", { RELEASE_MESSAGE: message }), 0);
  assert.notEqual(
    check("release", { RELEASE_MESSAGE: subject, GITHUB_REF: "refs/heads/dev" }, ["--publish"]),
    0,
  );
});
