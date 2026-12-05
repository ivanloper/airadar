/**
 * Histórico por periodos largos (3 meses, 6 meses, último año) como JSON aparte.
 * En GitHub Pages se genera como archivo estático.
 */
import { getDb, isDbConfigured } from "@/db/client";
import { webDataset } from "@/lib/datasets";
import { renderPerRequest } from "@/lib/mode";
import { LONG_PERIODS, PERIOD_DAYS, type LongPeriod } from "@/lib/time";

export function longPeriodParams() {
  return LONG_PERIODS.map((p) => ({ file: `${p}.json` }));
}

export async function longPeriodJson(file: string, platforms: string[]) {
  await renderPerRequest();
  const period = file.replace(/\.json$/, "") as LongPeriod;
  if (!(LONG_PERIODS as readonly string[]).includes(period)) return Response.json({ error: "Periodo no válido" }, { status: 404 });
  if (!isDbConfigured()) return Response.json({ rows: [], sourceList: [] });
  return Response.json(await webDataset(getDb(), new Date(), PERIOD_DAYS[period] + 1, platforms));
}
