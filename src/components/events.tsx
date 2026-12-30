import Link from "next/link";
import type { listAudit } from "@/lib/audit";
import { promptHref, Stamp } from "./ui";

type EventRow = Awaited<ReturnType<typeof listAudit>>[number];
const labels: Record<string, string> = {
  "prompt.created": "Created prompt",
  "prompt.version_created": "Saved version",
  "prompt.deployed": "Deployed",
  "prompt.rolled_back": "Rolled back",
  "api_key.created": "Issued API key",
  "api_key.revoked": "Revoked API key",
  "team.initialized": "Created first admin",
  "team.created": "Added teammate",
  "team.removed": "Removed teammate",
};

function field(value: unknown, name: string) {
  if (!value || typeof value !== "object") return "";
  const result = (value as Record<string, unknown>)[name];
  return typeof result === "string" || typeof result === "number" ? String(result) : "";
}

function summary({ before, after }: EventRow) {
  const version = field(after, "version");
  const previous = field(before, "version");
  const target = version ? (previous ? "v" + previous + " → " : "") + "v" + version : "";
  return [
    field(after, "env"),
    target,
    field(after, "message"),
    field(after ?? before, "name"),
    field(after ?? before, "email"),
    field(after ?? before, "role"),
    field(after ?? before, "prefix"),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function Events({ events }: { events: EventRow[] }) {
  if (!events.length) return <p className="description">No matching changes.</p>;
  return (
    <ol className="records">
      {events.map((event) => (
        <li key={event.id}>
          <div className="entry">
            <div className="row">
              <strong>{labels[event.action] ?? event.action}</strong>
              {event.promptKey && (
                <Link href={promptHref(event.promptKey)} className="mono">
                  {event.promptKey}
                </Link>
              )}
            </div>
            {summary(event) && <p>{summary(event)}</p>}
            <p className="hint">{event.actorEmail}</p>
          </div>
          <Stamp value={event.createdAt} />
        </li>
      ))}
    </ol>
  );
}
