import Link from "next/link";
import { RADAR_SECTIONS } from "@/lib/sections";

/** Departamentos reales del radar. La línea solo une secciones del mismo grupo. */
const LINKS: [string, string][] = [
  ["modelos", "agentes"],
  ["agentes", "mcp"],
  ["seo", "geo"],
  ["geo", "marketing"],
  ["diseno", "infra"],
];

const POS: Record<string, { x: number; y: number }> = {
  modelos: { x: 78, y: 54 },
  agentes: { x: 230, y: 42 },
  mcp: { x: 382, y: 54 },
  seo: { x: 70, y: 148 },
  geo: { x: 214, y: 160 },
  marketing: { x: 370, y: 148 },
  diseno: { x: 132, y: 236 },
  infra: { x: 318, y: 236 },
};

export function SignalMap() {
  const bySlug = new Map(RADAR_SECTIONS.map((section) => [section.slug, section]));
  return (
    <section aria-labelledby="signal-map" className="mb-10">
      <h2 id="signal-map" className="kicker">
        Mapa de señales
      </h2>
      <p className="mt-2 max-w-xl text-sm text-ink-2">Las secciones del radar. Cada línea une las que pertenecen al mismo departamento.</p>
      <div className="relative mt-4 overflow-x-auto">
        <div className="relative h-[270px] min-w-[460px]">
          <svg viewBox="0 0 460 270" className="absolute inset-0 h-full w-full text-data" aria-hidden>
            {LINKS.map(([from, to]) => {
              const a = POS[from];
              const b = POS[to];
              if (!a || !b) return null;
              return <line key={`${from}-${to}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeOpacity="0.55" />;
            })}
          </svg>
          {RADAR_SECTIONS.map((section) => {
            const pos = POS[section.slug];
            if (!pos) return null;
            return (
              <Link
                key={section.slug}
                href={`/radar/${section.slug}`}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-line bg-surface px-3 py-2 text-sm font-medium hover:border-signal hover:text-signal"
                style={{ left: `${(pos.x / 460) * 100}%`, top: `${(pos.y / 270) * 100}%` }}
              >
                {section.title}
              </Link>
            );
          })}
        </div>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {RADAR_SECTIONS.map((section) => (
          <li key={section.slug}>
            <Link href={`/radar/${section.slug}`} className="text-ink-2 underline decoration-line underline-offset-2 hover:text-signal">
              {bySlug.get(section.slug)?.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
