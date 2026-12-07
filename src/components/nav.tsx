"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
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

const GROUPS = [
  { label: "Inteligencia", hrefs: ["/", "/github", "/web", "/oportunidades"] },
  { label: "Búsqueda", hrefs: ["/radar/seo", "/radar/geo", "/radar/marketing"] },
  { label: "Laboratorio", hrefs: ["/laboratorio", "/radar/modelos", "/radar/agentes", "/radar/mcp"] },
  { label: "Conocimiento", hrefs: ["/stack", "/radar/diseno", "/radar/infra", "/historico", "/fuentes"] },
];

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
            active ? "bg-signal-soft font-semibold text-ink shadow-[inset_2px_0_0_var(--signal)]" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
          }`}
        >
          <span>{n.label}</span>
          {off && <span className="text-[11px] text-ink-3">sin conectar</span>}
        </Link>
      </li>
    );
  };
  const byHref = new Map(NAV.map((n) => [n.href, n]));
  return (
    <nav aria-label="Secciones" className="space-y-5">
      {GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-1 px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-3">{group.label}</p>
          <ul className="space-y-0.5">{group.hrefs.map((href) => byHref.get(href)).filter((n) => n != null).map((n) => item(n))}</ul>
        </div>
      ))}
      <ul className="space-y-0.5 border-t border-line pt-4">
        {NAV.filter((n) => !GROUPS.some((g) => g.hrefs.includes(n.href))).map(item)}
        {secondary(showAdmin).map(item)}
      </ul>
    </nav>
  );
}

const BOTTOM = [
  { href: "/", label: "Inicio" },
  { href: "/oportunidades", label: "Radar" },
  { href: "/laboratorio", label: "Lab" },
  { href: "/laboratorio#informe", label: "Informes" },
];

const MenuContext = createContext<{ open: boolean; setOpen: (value: boolean | ((value: boolean) => boolean)) => void } | null>(null);

export function MenuState({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <MenuContext.Provider value={{ open, setOpen }}>{children}</MenuContext.Provider>;
}

function useMenu() {
  const menu = useContext(MenuContext);
  if (!menu) throw new Error("El menú móvil necesita MenuState.");
  return menu;
}

export function BottomNav() {
  const { setOpen } = useMenu();
  const pathname = usePathname();
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [pathname]);
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="grid grid-cols-5">
        {BOTTOM.map((item) => {
          const informes = item.href.endsWith("#informe");
          const active = informes ? pathname === "/laboratorio" && hash === "#informe" : item.href === "/laboratorio" ? pathname === "/laboratorio" && hash !== "#informe" : isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link href={item.href} aria-current={active ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center text-[11px] ${active ? "font-semibold text-signal" : "text-ink-3"}`}>
                {item.label}
              </Link>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={() => setOpen(true)} className="flex min-h-14 w-full flex-col items-center justify-center text-[11px] text-ink-3">
            Más
          </button>
        </li>
      </ul>
    </nav>
  );
}

export function MobileNav({ planned, showAdmin }: { planned: string[]; showAdmin: boolean }) {
  const pathname = usePathname();
  const { open, setOpen } = useMenu();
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
  }, [open, setOpen]);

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
        <nav id="menu-movil" aria-label="Secciones" className="fixed inset-0 top-[4.5rem] z-30 overflow-y-auto bg-bg px-4 py-4">
          {GROUPS.map((group) => (
            <div key={group.label} className="mb-4">
              <p className="kicker mb-1">{group.label}</p>
              <ul>
                {group.hrefs.flatMap((href) => {
                  const item = links.find((entry) => entry.href === href);
                  return item ? [item] : [];
                }).map((n) => {
                  const active = isActive(pathname, n.href);
                  const off = planned.includes(n.href);
                  return (
                    <li key={n.href}>
                      <Link href={n.href} aria-current={active ? "page" : undefined} className={`flex min-h-12 items-center justify-between rounded-xl px-3 text-base ${active ? "bg-signal-soft font-semibold text-ink" : "text-ink-2"}`}>
                        <span>{n.label}</span>
                        {off && <span className="text-xs text-ink-3">sin conectar</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <ul className="border-t border-line pt-3">
            {links.filter((n) => !GROUPS.some((g) => g.hrefs.includes(n.href))).map((n) => {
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
