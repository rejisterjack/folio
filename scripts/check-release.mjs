import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { version } = JSON.parse(readFileSync("packages/sdk/package.json", "utf8"));
const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
assert.equal(lock.packages["packages/sdk"].version, version);
const subject = (process.env.RELEASE_MESSAGE ?? "").split(/\r?\n/)[0];
const publish = process.argv.includes("--publish");
const tag = "sdk-v" + version;
if (publish || /^release: sdk-v/i.test(subject)) {
  assert.equal(subject, "release: " + tag, "Release subject must match the SDK version");
  if (publish) {
    assert.equal(process.env.GITHUB_REF, "refs/heads/main");
    const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
    const head = git("rev-parse", "HEAD");
    assert.equal(head, process.env.GITHUB_SHA);
    assert.equal(git("log", "-1", "--format=%s"), subject);
    const reference = "refs/tags/" + tag;
    const tagStatus = spawnSync("git", ["show-ref", "--verify", "--quiet", reference]).status;
    assert(tagStatus === 0 || tagStatus === 1);
    if (tagStatus === 0) assert.equal(git("rev-list", "-1", reference), head);
  }
}
