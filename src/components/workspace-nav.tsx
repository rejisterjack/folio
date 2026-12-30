"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";

const links = [
  ["/prompts", "Prompts"],
  ["/audit", "Audit"],
  ["/settings/keys", "API keys"],
  ["/settings/team", "Team"],
];

export function WorkspaceNav() {
  const path = usePathname();
  return (
    <nav aria-label="Workspace" className="workspace-nav">
      {links.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href || path.startsWith(href + "/") ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
