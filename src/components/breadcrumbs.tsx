"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "./nav";

export function Breadcrumbs() {
  const pathname = usePathname();
  const current = NAV.find((item) => item.href === pathname);
  const trail =
    pathname === "/"
      ? [{ href: "/", label: "Overview" }]
      : pathname.startsWith("/t/")
        ? [
            { href: "/", label: "Overview" },
            { href: "/oportunidades", label: "Radar" },
            { href: pathname, label: "Ficha" },
          ]
        : [
            { href: "/", label: "Overview" },
            { href: pathname, label: current?.label ?? "Sección" },
          ];

  return (
    <nav aria-label="Migas" className="flex min-w-0 items-center gap-2 text-sm text-ink-3">
      {trail.map((item, index) => {
        const last = index === trail.length - 1;
        return (
          <span key={item.href + item.label} className="flex min-w-0 items-center gap-2">
            {index > 0 && <span aria-hidden>/</span>}
            {last ? (
              <span className="truncate text-ink">{item.label}</span>
            ) : (
              <Link href={item.href} className="truncate hover:text-ink">
                {item.label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
