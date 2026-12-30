import type { DiffLine } from "@/lib/diff";

type Pair = { left?: DiffLine; right?: DiffLine };

function pairLines(lines: DiffLine[]) {
  const pairs: Pair[] = [];
  for (let i = 0; i < lines.length;) {
    if (lines[i].type === "same") {
      pairs.push({ left: lines[i], right: lines[i] });
      i++;
      continue;
    }
    const removed: DiffLine[] = [];
    const added: DiffLine[] = [];
    while (i < lines.length && lines[i].type !== "same") {
      (lines[i].type === "remove" ? removed : added).push(lines[i++]);
    }
    for (let k = 0; k < Math.max(removed.length, added.length); k++)
      pairs.push({ left: removed[k], right: added[k] });
  }
  return pairs;
}

function Cell({ line, side }: { line?: DiffLine; side: "left" | "right" }) {
  if (!line) return <td className="gap-cell" />;
  const num = side === "left" ? line.leftNo : line.rightNo;
  const sign = line.type === "add" ? "+" : line.type === "remove" ? "−" : "";
  return (
    <td className={"cell " + line.type}>
      <div className="line">
        <span className="gutter">{num}</span>
        <span aria-hidden="true" className="sign">
          {sign}
        </span>
        {line.type !== "same" && <span className="sr-only">{line.type === "add" ? "Added" : "Removed"}</span>}
        <code>{line[side]}</code>
      </div>
    </td>
  );
}

export function Comparison({ lines, from, to }: { lines: DiffLine[]; from: number; to: number }) {
  return (
    <div className="comparison">
      <table>
        <caption className="sr-only">Version comparison</caption>
        <thead>
          <tr>
            <th scope="col">Original · v{from}</th>
            <th scope="col">Compared · v{to}</th>
          </tr>
        </thead>
        <tbody>
          {pairLines(lines).map((pair, index) => (
            <tr key={index}>
              <Cell line={pair.left} side="left" />
              <Cell line={pair.right} side="right" />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
