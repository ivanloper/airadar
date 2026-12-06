"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { matchesQuery, type SearchSignal } from "@/lib/search";
import { NAV } from "./nav";

type Place = { href: string; title: string; hint: string };

const SearchContext = createContext<(() => void) | null>(null);

export function SearchButton({ compact = false }: { compact?: boolean }) {
  const open = useContext(SearchContext);
  if (!open) return null;
  return (
    <button
      type="button"
      onClick={open}
      aria-label={compact ? "Buscar" : undefined}
      className={`inline-flex items-center rounded-xl border border-line bg-surface text-sm text-ink-2 hover:border-ink-3 hover:text-ink ${
        compact ? "size-11 justify-center" : "h-10 w-full justify-between gap-3 px-3"
      }`}
    >
      {compact ? (
        <svg viewBox="0 0 20 20" className="size-4 fill-current" aria-hidden>
          <path d="M8.5 2.5a6 6 0 1 0 3.7 10.7l3.8 3.8 1.2-1.2-3.8-3.8A6 6 0 0 0 8.5 2.5Zm0 1.8a4.2 4.2 0 1 1 0 8.4 4.2 4.2 0 0 1 0-8.4Z" />
        </svg>
      ) : (
        <>
          <span>Buscar</span>
          <kbd className="font-mono text-[10px] text-ink-3">Ctrl K</kbd>
        </>
      )}
    </button>
  );
}

export function SearchRoot({
  signals,
  planned,
  showAdmin,
  children,
}: {
  signals: SearchSignal[] | null;
  planned: string[];
  showAdmin: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<SearchSignal[]>(signals ?? []);
  const titleId = useId();
  const listId = useId();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (signals) return;
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    let cancelled = false;
    fetch(`${base}/busqueda.json`)
      .then((response) => (response.ok ? response.json() : { signals: [] }))
      .then((data: { signals?: SearchSignal[] }) => {
        if (!cancelled) setLoaded(Array.isArray(data.signals) ? data.signals : []);
      })
      .catch(() => {
        if (!cancelled) setLoaded([]);
      });
    return () => {
      cancelled = true;
    };
  }, [signals]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const places = useMemo<Place[]>(() => {
    const items = NAV.map((item) => ({
      href: item.href,
      title: item.label,
      hint: planned.includes(item.href) ? "sin conectar" : "Sección",
    }));
    items.push({ href: "/tendencias", title: "Publicadas", hint: "Sección" });
    if (showAdmin) items.push({ href: "/admin", title: "Revisión", hint: "Sección" });
    return items;
  }, [planned, showAdmin]);

  const results = useMemo(() => {
    const sections = places.filter((place) => matchesQuery(query, place.title, place.hint)).slice(0, 8);
    const hits = loaded
      .filter((signal) => matchesQuery(query, signal.title, signal.hint))
      .slice(0, query.trim() ? 12 : 6)
      .map((signal) => ({ href: `/t/${signal.slug}`, title: signal.title, hint: signal.hint }));
    return [
      ...(sections.length ? [{ label: "Secciones", items: sections }] : []),
      ...(hits.length ? [{ label: "Señales", items: hits }] : []),
    ];
  }, [loaded, places, query]);

  const flat = results.flatMap((group) => group.items);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previous;
    };
  }, [open]);

  function go(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  function onDialogKey(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((value) => (flat.length ? (value + 1) % flat.length : 0));
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((value) => (flat.length ? (value - 1 + flat.length) % flat.length : 0));
    }
    if (event.key === "Enter" && flat[active]) {
      event.preventDefault();
      go(flat[active].href);
    }
  }

  let cursor = 0;

  return (
    <SearchContext.Provider value={() => setOpen(true)}>
      {children}
      {open && (
        <div className="fixed inset-0 z-50 bg-ink/40 px-4 pt-[12vh]" onMouseDown={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="mx-auto w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-lg"
            onMouseDown={(event) => event.stopPropagation()}
            onKeyDown={onDialogKey}
          >
            <h2 id={titleId} className="sr-only">
              Buscar en AI Radar
            </h2>
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Señal, sección o página"
              aria-controls={listId}
              aria-activedescendant={flat[active] ? `hit-${active}` : undefined}
              className="h-14 w-full border-b border-line bg-transparent px-4 text-base outline-none"
            />
            <div id={listId} role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
              {flat.length ? (
                results.map((group) => (
                  <div key={group.label} className="mb-2 last:mb-0">
                    <p className="px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-3">{group.label}</p>
                    <ul>
                      {group.items.map((item) => {
                        const index = cursor++;
                        const selected = index === active;
                        return (
                          <li key={item.href + item.title}>
                            <Link
                              id={`hit-${index}`}
                              role="option"
                              aria-selected={selected}
                              href={item.href}
                              onClick={() => {
                                setOpen(false);
                                setQuery("");
                              }}
                              onMouseEnter={() => setActive(index)}
                              className={`flex items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-sm ${
                                selected ? "bg-signal-soft text-ink" : "text-ink-2"
                              }`}
                            >
                              <span className="min-w-0 truncate font-medium">{item.title}</span>
                              <span className="shrink-0 text-xs text-ink-3">{item.hint}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))
              ) : (
                <p className="px-3 py-6 text-center text-sm text-ink-2">Nada coincide con esa búsqueda.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </SearchContext.Provider>
  );
}
