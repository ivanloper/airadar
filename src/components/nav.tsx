"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { RADAR_SECTIONS } from "@/lib/sections";

export const NAV = [
  { href: "/", label: "Overview" },
  { href: "/github", label: "GitHub" },
  { href: "/x", label: "X / Twitter" },
  { href: "/reddit", label: "Reddit" },
  { href: "/youtube", label: "YouTube" },
  { href: "/web", label: "Web y lanzamientos" },
  { href: "/oportunidades", label: "Oportunidades" },
  ...RADAR_SECTIONS.map((section) => ({ href: `/radar/${section.slug}`, label: section.title })),
  { href: "/stack", label: "Mi stack" },
  { href: "/laboratorio", label: "Laboratorio" },
  { href: "/historico", label: "Histórico" },
  { href: "/fuentes", label: "Fuentes" },
];

const SECONDARY = [
  { href: "/tendencias", label: "Publicadas" },
  { href: "/admin", label: "Revisión" },
];
const secondary = (showAdmin: boolean) => SECONDARY.filter((n) => showAdmin || n.href !== "/admin");

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function SideNav({ planned, showAdmin }: { planned: string[]; showAdmin: boolean }) {
  const pathname = usePathname();
  const item = (n: { href: string; label: string }) => {
    const active = isActive(pathname, n.href);
    const off = planned.includes(n.href);
    return (
      <li key={n.href}>
        <Link
          href={n.href}
          aria-current={active ? "page" : undefined}
          className={`flex items-center justify-between rounded-md px-3 py-1.5 text-sm transition-colors ${
            active ? "bg-signal-soft font-semibold text-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
          }`}
        >
          <span>{n.label}</span>
          {off && <span className="text-[11px] text-ink-3">sin conectar</span>}
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Secciones" className="space-y-6">
      <ul className="space-y-0.5">{NAV.map(item)}</ul>
      <ul className="space-y-0.5 border-t border-line pt-4">{secondary(showAdmin).map(item)}</ul>
    </nav>
  );
}

export function MobileNav({ planned, showAdmin }: { planned: string[]; showAdmin: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const links = [...NAV, ...secondary(showAdmin)];

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="menu-movil"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-ink"
      >
        <svg viewBox="0 0 20 20" className="size-4 fill-current" aria-hidden>
          {open ? (
            <path d="M4.2 3.1 10 8.9l5.8-5.8 1.1 1.1L11.1 10l5.8 5.8-1.1 1.1L10 11.1l-5.8 5.8-1.1-1.1L8.9 10 3.1 4.2l1.1-1.1Z" />
          ) : (
            <path d="M2.5 4.5h15v1.8h-15V4.5Zm0 4.6h15v1.8h-15V9.1Zm0 4.6h15v1.8h-15v-1.8Z" />
          )}
        </svg>
        {open ? "Cerrar" : "Menú"}
      </button>
      {open && (
        <nav id="menu-movil" aria-label="Secciones" className="fixed inset-0 top-[4.5rem] z-30 overflow-y-auto bg-bg px-4 py-3">
          <ul className="space-y-1">
            {links.map((n) => {
              const active = isActive(pathname, n.href);
              const off = planned.includes(n.href);
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-12 items-center justify-between rounded-xl px-4 text-base ${
                      active ? "bg-signal-soft font-semibold text-ink" : "text-ink-2"
                    }`}
                  >
                    <span>{n.label}</span>
                    {off && <span className="text-xs text-ink-3">sin conectar</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}
