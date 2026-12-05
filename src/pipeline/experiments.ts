/**
 * Cola del laboratorio: una fila por tendencia que el análisis recomienda probar o aprender.
 * No ejecuta nada. No pisa un estado que ya haya decidido una persona.
 */
import { and, eq, gte, inArray, ne } from "drizzle-orm";
import type { Db } from "@/db/client";
import { experiments, trendAnalyses, trends } from "@/db/schema";
import type { AppConfig } from "@/lib/config";
import { parseAnalysis } from "./analyze";

export const EXPERIMENT_STATUSES = {
  propuesto: "Propuesto",
  autorizado: "Autorizado",
  hecho: "Hecho",
  descartado: "Descartado",
} as const;
export type ExperimentStatus = keyof typeof EXPERIMENT_STATUSES;

const OPEN_VERDICTS = new Set(["probar", "aprender"]);
const MAX_NEW = 15;

export async function syncExperiments(db: Db, config: AppConfig, now: Date) {
  const rows = await db
    .select({ trend: trends, analysis: trendAnalyses })
    .from(trends)
    .innerJoin(trendAnalyses, eq(trendAnalyses.trendId, trends.id))
    .where(and(gte(trends.score, config.AI_MIN_SCORE), ne(trends.status, "archived")))
    .limit(40);

  const ids = rows.map((r) => r.trend.id);
  const existing = new Map(
    ids.length
      ? (await db.select().from(experiments).where(inArray(experiments.trendId, ids))).map((e) => [e.trendId, e])
      : [],
  );

  let created = 0;
  for (const { trend, analysis } of rows) {
    const parsed = parseAnalysis(analysis.data);
    if (!parsed) continue;
    const current = existing.get(trend.id);
    const wanted = OPEN_VERDICTS.has(parsed.veredicto);
    if (!wanted) {
      if (current?.status === "propuesto") {
        await db.update(experiments).set({ status: "descartado", note: "El análisis ya no recomienda probarlo.", updatedAt: now }).where(eq(experiments.trendId, trend.id));
      }
      continue;
    }
    if (!current) {
      if (created >= MAX_NEW) continue;
      await db.insert(experiments).values({ trendId: trend.id, hypothesis: parsed.experimento_minimo, status: "propuesto", updatedAt: now });
      created++;
      continue;
    }
    if (current.status === "propuesto" && current.hypothesis !== parsed.experimento_minimo) {
      await db.update(experiments).set({ hypothesis: parsed.experimento_minimo, updatedAt: now }).where(eq(experiments.trendId, trend.id));
    }
  }
  return { created };
}
