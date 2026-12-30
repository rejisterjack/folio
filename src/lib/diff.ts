export type DiffLine = {
  type: "same" | "add" | "remove";
  left?: string;
  right?: string;
  leftNo?: number;
  rightNo?: number;
};

type Edit = DiffLine["type"];

// A full Myers trace on unrelated prompts needs quadratic space in the
// number of edits. Bound both the trace and matching work per comparison.
const MAX_DISTANCE = 320;
const MAX_COMPARISONS = 1_000_000;

function edits(a: string[], b: string[]): Edit[] | null {
  const n = a.length;
  const m = b.length;
  if (Math.abs(n - m) > MAX_DISTANCE) return null;
  const v = new Map<number, number>([[1, 0]]);
  const trace: Map<number, number>[] = [];
  let comparisons = 0;
  const inserted = (step: Map<number, number>, k: number, d: number) =>
    k === -d || (k !== d && (step.get(k - 1) ?? 0) < (step.get(k + 1) ?? 0));
  for (let d = 0; d <= Math.min(n + m, MAX_DISTANCE); d++) {
    trace.push(new Map(v));
    for (let k = -d; k <= d; k += 2) {
      let x = inserted(v, k, d) ? (v.get(k + 1) ?? 0) : (v.get(k - 1) ?? 0) + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        if (++comparisons > MAX_COMPARISONS) return null;
        x++;
        y++;
      }
      v.set(k, x);
      if (x < n || y < m) continue;
      const result: Edit[] = [];
      for (let depth = d; depth >= 0; depth--) {
        const prev = trace[depth]!;
        const add = inserted(prev, x - y, depth);
        const diagonal = x - y + (add ? 1 : -1);
        const prevX = prev.get(diagonal) ?? 0;
        const prevY = prevX - diagonal;
        while (x > prevX && y > prevY) {
          result.push("same");
          x--;
          y--;
        }
        if (depth === 0) break;
        result.push(add ? "add" : "remove");
        x = prevX;
        y = prevY;
      }
      return result.reverse();
    }
  }
  return null;
}

export function compareLines(before: string, after: string, offset = 0, limit = Infinity) {
  const a = before.split("\n");
  const b = after.split("\n");
  let prefix = 0;
  const shorter = Math.min(a.length, b.length);
  while (prefix < shorter && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < shorter - prefix && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) suffix++;

  const middle = edits(a.slice(prefix, a.length - suffix), b.slice(prefix, b.length - suffix));
  const lines: DiffLine[] = [];
  let left = 0,
    right = 0,
    total = 0,
    added = 0,
    removed = 0;
  function append(type: Edit) {
    if (type !== "add") left++;
    if (type !== "remove") right++;
    if (type === "add") added++;
    if (type === "remove") removed++;
    const row = total++;
    if (row < offset || row >= offset + limit) return;
    if (type === "same")
      lines.push({ type, left: a[left - 1], leftNo: left, right: b[right - 1], rightNo: right });
    else if (type === "add") lines.push({ type, right: b[right - 1], rightNo: right });
    else lines.push({ type, left: a[left - 1], leftNo: left });
  }
  for (let i = 0; i < prefix; i++) append("same");
  if (middle) {
    for (const change of middle) append(change);
  } else {
    // Keep the full text and exact numbering even when the changed block
    // is too large to find a minimal sequence of edits.
    while (left < a.length - suffix) append("remove");
    while (right < b.length - suffix) append("add");
  }
  for (let i = 0; i < suffix; i++) append("same");
  return { lines, total, added, removed, coarse: middle === null };
}

export function diffLines(before: string, after: string) {
  return compareLines(before, after).lines;
}
