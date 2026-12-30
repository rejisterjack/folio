import Link from "next/link";
import Image from "next/image";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link className="brand" href={href}>
      <Image src="/logo.svg" alt="" width={36} height={36} unoptimized />
      Folio
    </Link>
  );
}

export function Feedback({ error, notice }: { error: string; notice?: string }) {
  if (error)
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  if (notice)
    return (
      <p className="notice" role="status">
        {notice}
      </p>
    );
  return null;
}

export function Loading({ children }: { children?: React.ReactNode }) {
  return (
    <p className="loading" role="status">
      {children || "Loading…"}
    </p>
  );
}

// The SDK permits "new" as a prompt key, which overlaps the creation page.
export function promptHref(key: string) {
  return key === "new" ? "/prompts/new?view=detail" : "/prompts/" + encodeURIComponent(key);
}

export function Stamp({ value }: { value: string }) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return <time dateTime={date.toISOString()}>{date.toISOString().slice(0, 16).replace("T", " ")} UTC</time>;
}
