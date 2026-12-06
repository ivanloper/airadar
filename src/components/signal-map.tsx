import Link from "next/link";
import { RADAR_SECTIONS } from "@/lib/sections";

/** Mapa de señales: las secciones reales del radar, en lista y en una fila de nodos. */
export function SignalMap() {
  return (
    <section aria-labelledby="signal-map" className="mb-8">
      <h2 id="signal-map" className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-3">
        Mapa de señales
      </h2>
      <ul className="flex gap-2 overflow-x-auto pb-1">
        {RADAR_SECTIONS.map((section) => (
          <li key={section.slug} className="shrink-0">
            <Link href={`/radar/${section.slug}`} className="block rounded-2xl border border-line bg-surface px-4 py-3 text-sm font-medium hover:border-signal">
              {section.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
