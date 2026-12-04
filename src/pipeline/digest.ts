/**
 * Resumen de los viernes por la mañana (Europe/Madrid, o la zona de APP_TIMEZONE).
 * Se guarda siempre. Solo se envía por Telegram si el bot está configurado, y una vez por fecha.
 */
import { and, desc, eq, gte, ne } from "drizzle-orm";
import { postTelegram } from "@/pipeline/alerts";
import type { Db } from "@/db/client";
import { experiments, trendAnalyses, trends } from "@/db/schema";
import type { AppConfig } from "@/lib/config";
import { getSetting, setSetting } from "@/lib/settings";
import { isWeeklyDigestSlot, localDateKey } from "@/lib/time";
import { truncate } from "@/lib/text";
import { parseAnalysis, VERDICTS } from "./analyze";
import { isAdultContent } from "./autopublish";

export const DIGEST_SETTING = "weekly.digest";

export interface StoredDigest {
  date: string;
  text: string;
  at: string;
}

export async function buildWeeklyDigest(db: Db, config: AppConfig, now: Date) {
  const since = new Date(now.getTime() - 7 * 86_400_000);
  const base = config.APP_URL.replace(/\/$/, "");
  const top = await db
    .select({ t: trends, a: trendAnalyses })
    .from(trends)
    .leftJoin(trendAnalyses, eq(trendAnalyses.trendId, trends.id))
    .where(and(gte(trends.lastSignalAt, since), ne(trends.status, "archived"), gte(trends.score, config.REVIEW_MIN_SCORE)))
    .orderBy(desc(trends.score))
    .limit(12);

  const lines = [`Radar semanal · ${localDateKey(now, config.APP_TIMEZONE)}`, ""];
  const picked = top.filter(({ t }) => !isAdultContent(t.title, t.summary)).slice(0, 8);
  if (!picked.length) lines.push("Esta semana no hay tendencias por encima del umbral de revisión.");
  else {
    lines.push("Prioridad");
    for (const { t, a } of picked) {
      const verdict = parseAnalysis(a?.data)?.veredicto;
      lines.push(`• ${t.title} · ${Math.round(t.score)}${verdict ? ` · ${VERDICTS[verdict]}` : ""}`);
      lines.push(`  ${base}/t/${t.slug}/`);
    }
  }

  const lab = await db
    .select({ hypothesis: experiments.hypothesis, title: trends.title, slug: trends.slug })
    .from(experiments)
    .innerJoin(trends, eq(trends.id, experiments.trendId))
    .where(eq(experiments.status, "propuesto"))
    .limit(5);
  if (lab.length) {
    lines.push("", "Para el laboratorio");
    for (const row of lab) lines.push(`• ${row.title}: ${truncate(row.hypothesis, 180)}`);
  }
  return lines.join("\n");
}

export async function maybeWeeklyDigest(db: Db, config: AppConfig, now: Date, fetchImpl: typeof fetch = fetch, log: (m: string) => void = () => {}) {
  if (!isWeeklyDigestSlot(now, config.APP_TIMEZONE)) return { saved: false };
  const date = localDateKey(now, config.APP_TIMEZONE);
  const prev = await getSetting<StoredDigest>(db, DIGEST_SETTING);
  if (prev?.date === date) return { saved: false };
  const text = await buildWeeklyDigest(db, config, now);
  await setSetting(db, DIGEST_SETTING, { date, text, at: now.toISOString() } satisfies StoredDigest);
  if (config.TELEGRAM_BOT_TOKEN && config.TELEGRAM_CHAT_ID) {
    try {
      await postTelegram(config, truncate(text, 3500), fetchImpl);
      log(`Resumen semanal enviado por Telegram (${date}).`);
    } catch (err) {
      log(`✗ Resumen semanal: ${(err as Error).message}`);
    }
  } else {
    log(`Resumen semanal guardado (${date}). Sin Telegram.`);
  }
  return { saved: true };
}
