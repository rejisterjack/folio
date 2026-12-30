"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function callApi<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  const response = await fetch(path, { ...init, headers, cache: "no-store" });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const message =
      response.status < 500 && typeof data?.error === "string"
        ? data.error
        : "Folio is unavailable. Try again.";
    throw new ApiError(response.status, message);
  }
  return data as T;
}

export function failure(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "Could not reach Folio. Check your connection and try again.";
}

// Also lock submissions between a successful mutation and fresh server props.
export function useMutation() {
  const router = useRouter();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function run(work: () => Promise<string | void>) {
    if (locked.current || refreshing) return;
    locked.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await work();
      if (result) {
        setNotice(result);
        startTransition(() => router.refresh());
      }
    } catch (e) {
      setError(failure(e));
      if (e instanceof ApiError && (e.status === 409 || e.status === 401))
        startTransition(() => router.refresh());
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return { run, error, notice, pending: busy || refreshing };
}
