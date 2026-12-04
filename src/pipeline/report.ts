/**
 * Informe de la Fase 4: acierto de las recomendaciones, pesos y salud de la última recogida.
 * Se recalcula en cada ejecución. El ajuste de pesos solo se escribe cuando cambian las decisiones.
 */
import { desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { connectorRuns, experiments, trends } from "@/db/schema";
import type { AppConfig } from "@/lib/config";
import { DEFAULT_WEIGHTS, FACTOR_LABELS, type FactorKey, type Weights } from "@/lib/scoring";
import { getSetting, setSetting } from "@/lib/settings";
import { localDateKey } from "@/lib/time";
import { sha256, stableStringify } from "@/lib/text";
import { learnWeights, MIN_DECISIONS, type WeightSample } from "@/lib/weights";
import { tokensUsedLast24h } from "./analyze";
import { loadWeights } from "./refresh";

export const REPORT_SETTING = "report.latest";
const WEIGHTS_META = "scoring.weightsMeta";

export interface StoredReport {
  at: string;
  text: string;
}

export interface ReportInput {
  date: string;
  hecho: number;
  descartado: number;
  propuesto: number;
  weights: Weights;
  weightsNote: string | null;
  tokens24h: number;
  runs: { source: string; status: string }[];
}

export function renderReport(input: ReportInput) {
  const decided = input.hecho + input.descartado;
  const lines = [
    `Informe · ${input.date}`,
    "",
    "Decisiones",
    decided
      ? `${input.hecho} hechas, ${input.descartado} descartadas${input.hecho + input.descartado ? ` · acierto ${Math.round((input.hecho / decided) * 100)}%` : ""}. ${input.propuesto} siguen propuestas.`
      : "Todavía no hay pruebas hechas ni descartadas.",
    decided < MIN_DECISIONS
      ? `Los pesos no se tocan hasta tener ${MIN_DECISIONS} decisiones, con alguna hecha y alguna descartada (ahora ${decided}).`
      : input.weightsNote ?? "Las decisiones no cambian los pesos.",
    "",
    "Pesos",
    ...((Object.keys(DEFAULT_WEIGHTS) as FactorKey[]).map((k) => `${FACTOR_LABELS[k]}: ${input.weights[k]}`)),
    "",
    "Recogida",
    `Tokens de IA en 24 h: ${input.tokens24h}.`,
  ];
  if (!input.runs.length) lines.push("Sin ejecuciones de conectores.");
  else for (const run of input.runs) lines.push(`• ${run.source}: ${run.status}`);
  return lines.join("\n");
}

function factorsOf(breakdown: unknown): Partial<Record<FactorKey, number>> {
  const factors = (breakdown as { factors?: Record<string, { value?: number }> } | null)?.factors;
  if (!factors) return {};
  const out: Partial<Record<FactorKey, number>> = {};
  for (const key of Object.keys(DEFAULT_WEIGHTS) as FactorKey[]) {
    const value = factors[key]?.value;
    if (typeof value === "number") out[key] = value;
  }
  return out;
}

export async function refreshReport(db: Db, config: AppConfig, now: Date, log: (m: string) => void = () => {}) {
  const [rows, counts, recent, tokens] = await Promise.all([
    db
      .select({ id: experiments.trendId, status: experiments.status, breakdown: trends.breakdown })
      .from(experiments)
      .innerJoin(trends, eq(trends.id, experiments.trendId))
      .where(inArray(experiments.status, ["hecho", "descartado"])),
    db
      .select({ status: experiments.status })
      .from(experiments)
      .where(inArray(experiments.status, ["propuesto", "autorizado"])),
    db.select({ source: connectorRuns.sourceKey, status: connectorRuns.status }).from(connectorRuns).orderBy(desc(connectorRuns.startedAt)).limit(40),
    tokensUsedLast24h(db, now),
  ]);

  const samples: WeightSample[] = rows
    .filter((r): r is typeof r & { status: "hecho" | "descartado" } => r.status === "hecho" || r.status === "descartado")
    .map((r) => ({ status: r.status, factors: factorsOf(r.breakdown) }));
  const weights = await loadWeights(db);
  const learned = learnWeights(weights, samples);
  const hash = sha256(stableStringify([...rows].sort((a, b) => a.id - b.id).map((r) => [r.id, r.status])));
  const meta = await getSetting<{ hash: string; note: string }>(db, WEIGHTS_META);
  let weightsNote = meta?.note ?? null;
  let used = weights;
  if (learned && meta?.hash !== hash) {
    await setSetting(db, "scoring.weights", learned.weights);
    await setSetting(db, WEIGHTS_META, { hash, note: learned.note, at: now.toISOString() });
    weightsNote = learned.note;
    used = learned.weights;
    log(`Pesos actualizados: ${learned.note}`);
  }

  const lastBySource = new Map<string, string>();
  for (const run of recent) if (!lastBySource.has(run.source)) lastBySource.set(run.source, run.status);
  const text = renderReport({
    date: localDateKey(now, config.APP_TIMEZONE),
    hecho: samples.filter((s) => s.status === "hecho").length,
    descartado: samples.filter((s) => s.status === "descartado").length,
    propuesto: counts.length,
    weights: used,
    weightsNote,
    tokens24h: tokens,
    runs: [...lastBySource.entries()].map(([source, status]) => ({ source, status })),
  });
  await setSetting(db, REPORT_SETTING, { at: now.toISOString(), text } satisfies StoredReport);
  return { adjusted: Boolean(learned && meta?.hash !== hash) };
}
