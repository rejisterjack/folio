import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compareLines, diffLines } from "./diff.ts";

describe("diffLines", () => {
  it("marks identical content as same", () => {
    const rows = diffLines("a\nb", "a\nb");
    assert.ok(rows.every((row) => row.type === "same"));
  });

  it("detects added and removed lines", () => {
    const rows = diffLines("hello", "hello\nworld");
    assert.ok(rows.some((row) => row.type === "add" && row.right === "world"));
  });
});

it("reconstructs both originals including empty lines, whitespace and repeated text", () => {
  const samples = ["", "a", "a\na\nb", "b\na\nb", "\n", "\r\n\n", "☺\n\tline \n", "𝄞", "line\n"];
  for (const before of samples)
    for (const after of samples) {
      const rows = diffLines(before, after);
      for (const [field, original] of [
        ["left", before],
        ["right", after],
      ] as const) {
        const numbered = rows.filter((row) => row[field] !== undefined);
        assert.equal(numbered.map((row) => row[field]).join("\n"), original);
        assert.deepEqual(
          numbered.map((row) => row[(field + "No") as "leftNo" | "rightNo"]),
          numbered.map((_, i) => i + 1),
        );
      }
    }
});

it("keeps common context and exact counts in a bounded fallback comparison", () => {
  const before = "start\n" + "a\n".repeat(90000) + "end";
  const after = "start\n" + "b\n".repeat(90000) + "end";
  const result = compareLines(before, after, 90000, 2);
  assert.equal(result.coarse, true);
  assert.equal(result.total, 180002);
  assert.equal(result.added, 90000);
  assert.equal(result.removed, 90000);
  assert.equal(result.lines.length, 2);
  assert.equal(result.lines[0]?.leftNo, 90001);
  assert.equal(result.lines[1]?.rightNo, 2);
  assert.equal(compareLines(before, after, 180001, 1).lines[0]?.type, "same");
});

it("supports very long lines without truncating or confusing content", () => {
  const value = "a".repeat(200000);
  assert.deepEqual(diffLines(value, "b"), [
    { type: "remove", left: value, leftNo: 1 },
    { type: "add", right: "b", rightNo: 1 },
  ]);
});
