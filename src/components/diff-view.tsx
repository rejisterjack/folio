"use client";

import { useEffect, useState } from "react";
import type { DiffLine } from "@/lib/diff";
import { callApi, failure } from "./client-api";
import { Comparison } from "./comparison";
import { Loading } from "./ui";

type ComparisonResponse = {
  lines: DiffLine[];
  total: number;
  added: number;
  removed: number;
  pageSize: number;
  coarse: boolean;
};

function ReadDiff({
  path,
  from,
  to,
  page,
  changePage,
}: {
  path: string;
  from: number;
  to: number;
  page: number;
  changePage: (page: number) => void;
}) {
  const [data, setData] = useState<ComparisonResponse | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    callApi<ComparisonResponse>(path, { signal: ctrl.signal })
      .then((body) => {
        if (!ctrl.signal.aborted) setData(body);
      })
      .catch((error) => {
        if (!ctrl.signal.aborted) setError(failure(error));
      });
    return () => ctrl.abort();
  }, [path, attempt]);
  if (error)
    return (
      <div className="row">
        <p className="error" role="alert">
          {error}
        </p>
        <button
          onClick={() => {
            setError("");
            setAttempt((a) => a + 1);
          }}
        >
          Retry comparison
        </button>
      </div>
    );
  if (!data) return <Loading>Comparing versions…</Loading>;
  const pages = Math.ceil(data.total / data.pageSize);
  return (
    <div className="stack">
      <p className="row hint" role="status">
        {data.added || data.removed ? (
          <>
            <span className="positive">+{data.added} added</span>
            <span className="negative">−{data.removed} removed</span>
          </>
        ) : (
          "These versions are identical."
        )}
        {data.coarse && (
          <span>Large comparison. The changed block is shown in full without individual line matching.</span>
        )}
      </p>
      {pages > 1 && (
        <nav aria-label="Diff pages" className="row">
          <button disabled={page === 1} onClick={() => changePage(page - 1)}>
            Previous
          </button>
          <span className="hint">
            Page {page} of {pages}
          </span>
          <button disabled={page === pages} onClick={() => changePage(page + 1)}>
            Next
          </button>
          <label>
            Jump to page
            <input
              key={page}
              type="number"
              defaultValue={page}
              min={1}
              max={pages}
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.currentTarget.validity.valid && e.currentTarget.value)
                  changePage(e.currentTarget.valueAsNumber);
              }}
            />
          </label>
        </nav>
      )}
      <Comparison lines={data.lines} from={from} to={to} />
    </div>
  );
}

export function DiffPanel({ promptKey, versions }: { promptKey: string; versions: number[] }) {
  const [from, setFrom] = useState(versions[1]);
  const [to, setTo] = useState(versions[0]);
  const [page, setPage] = useState(1);
  if (versions.length < 2)
    return <p className="description">Save at least two versions to compare them here.</p>;
  const path =
    "/api/prompts/" + encodeURIComponent(promptKey) + "/diff?from=" + from + "&to=" + to + "&page=" + page;
  const options = versions.map((n) => (
    <option key={n} value={n}>
      v{n}
    </option>
  ));
  return (
    <div className="stack">
      <div className="row">
        <label>
          From
          <select
            aria-label="From"
            value={from}
            onChange={(event) => {
              setFrom(Number(event.target.value));
              setPage(1);
            }}
          >
            {options}
          </select>
        </label>
        <label>
          To
          <select
            aria-label="To"
            value={to}
            onChange={(event) => {
              setTo(Number(event.target.value));
              setPage(1);
            }}
          >
            {options}
          </select>
        </label>
        <button
          className="align-end"
          onClick={() => {
            setFrom(to);
            setTo(from);
            setPage(1);
          }}
        >
          Swap
        </button>
      </div>
      <ReadDiff key={path} path={path} from={from} to={to} page={page} changePage={setPage} />
    </div>
  );
}
