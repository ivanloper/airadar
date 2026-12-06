/**
 * Partes de la mañana (zona de APP_TIMEZONE).
 * Cada día se guarda uno y, si hay bot, se envía por Telegram una sola vez:
 * de lunes a jueves y domingo el resumen del día, el viernes el de la semana y el sábado un artículo.
 */
import { and, desc, eq, gte, ne, sql } from "drizzle-orm";
import { postTelegram } from "@/pipeline/alerts";
import type { Db } from "@/db/client";
import { experiments, signals, trendAnalyses, trends } from "@/db/schema";
import type { AppConfig } from "@/lib/config";
import { getSetting, setSetting } from "@/lib/settings";
import { isDailyDigestSlot, isSaturdayPickSlot, isWeeklyDigestSlot, localDateKey } from "@/lib/time";
import { truncate } from "@/lib/text";
import { parseAnalysis, VERDICTS } from "./analyze";
import { isAdultContent } from "./autopublish";

export const DIGEST_SETTING = "weekly.digest";
export const DAILY_SETTING = "daily.digest";
export const SATURDAY_SETTING = "saturday.pick";

export interface StoredDigest {
  date: string;
  text: string;
  at: string;
}

export async function buildWeeklyDigest(db: Db, config: AppConfig, now: Date) {
  const since = new Date(now.getTime() - 7 * 86_400_000);
  const base = config.APP_URL.replace(/\/$/, "");
  const picked = (await rankedSince(db, config, since, 12)).slice(0, 8);

  const lines = [`Radar semanal · ${localDateKey(now, config.APP_TIMEZONE)}`, ""];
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
  const videos = await db
    .select({ title: signals.title, url: signals.url })
    .from(signals)
    .where(and(eq(signals.platform, "youtube"), gte(signals.lastObservedAt, since)))
    .orderBy(desc(sql`coalesce((${signals.metrics}->>'views')::int, 0)`))
    .limit(5);
  if (videos.length) {
    lines.push("", "Vídeos");
    for (const video of videos) lines.push(`• ${video.title}`, `  ${video.url}`);
  }
  return lines.join("\n");
}

async function rankedSince(db: Db, config: AppConfig, since: Date, limit: number) {
  const rows = await db
    .select({ t: trends, a: trendAnalyses })
    .from(trends)
    .leftJoin(trendAnalyses, eq(trendAnalyses.trendId, trends.id))
    .where(and(gte(trends.lastSignalAt, since), ne(trends.status, "archived"), gte(trends.score, config.REVIEW_MIN_SCORE)))
    .orderBy(desc(trends.score))
    .limit(limit);
  return rows.filter(({ t }) => !isAdultContent(t.title, t.summary));
}

function lineFor(base: string, t: { title: string; score: number; slug: string }, verdict?: string) {
  return [`• ${t.title} · ${Math.round(t.score)}${verdict ? ` · ${verdict}` : ""}`, `  ${base}/t/${t.slug}/`];
}

export async function buildDailyDigest(db: Db, config: AppConfig, now: Date) {
  const since = new Date(now.getTime() - 86_400_000);
  const base = config.APP_URL.replace(/\/$/, "");
  const picked = (await rankedSince(db, config, since, 12)).slice(0, 5);
  const lines = [`Resumen de hoy · ${localDateKey(now, config.APP_TIMEZONE)}`, ""];
  if (!picked.length) lines.push("Hoy no hay novedades por encima del umbral de revisión.");
  else {
    lines.push("Novedades");
    for (const { t, a } of picked) {
      const verdict = parseAnalysis(a?.data)?.veredicto;
      lines.push(...lineFor(base, t, verdict ? VERDICTS[verdict] : undefined));
    }
  }
  return lines.join("\n");
}

export async function buildSaturdayPick(db: Db, config: AppConfig, now: Date) {
  const since = new Date(now.getTime() - 14 * 86_400_000);
  const base = config.APP_URL.replace(/\/$/, "");
  const picked = (await rankedSince(db, config, since, 20)).find(({ t }) => t.kind === "article" || t.kind === "paper");
  const date = localDateKey(now, config.APP_TIMEZONE);
  if (!picked) return `Artículo destacado · ${date}\n\nEsta quincena no hay un artículo o paper por encima del umbral.`;
  const analysis = parseAnalysis(picked.a?.data);
  const lines = [
    `Artículo destacado · ${date}`,
    "",
    picked.t.title,
    `${Math.round(picked.t.score)}${analysis ? ` · ${VERDICTS[analysis.veredicto]}` : ""}`,
    `${base}/t/${picked.t.slug}/`,
    "",
    analysis?.resumen || picked.t.summary,
  ];
  if (analysis?.por_que_ahora) lines.push("", analysis.por_que_ahora);
  return lines.join("\n");
}

async function publishBrief(
  db: Db,
  config: AppConfig,
  now: Date,
  key: string,
  text: string,
  label: string,
  fetchImpl: typeof fetch,
  log: (m: string) => void,
) {
  const date = localDateKey(now, config.APP_TIMEZONE);
  const prev = await getSetting<StoredDigest>(db, key);
  if (prev?.date === date) return { saved: false };
  await setSetting(db, key, { date, text, at: now.toISOString() } satisfies StoredDigest);
  if (config.TELEGRAM_BOT_TOKEN && config.TELEGRAM_CHAT_ID) {
    try {
      await postTelegram(config, truncate(text, 3500), fetchImpl);
      log(`${label} enviado por Telegram (${date}).`);
    } catch (err) {
      log(`✗ ${label}: ${(err as Error).message}`);
    }
  } else {
    log(`${label} guardado (${date}). Sin Telegram.`);
  }
  return { saved: true };
}

export async function maybeDailyDigest(db: Db, config: AppConfig, now: Date, fetchImpl: typeof fetch = fetch, log: (m: string) => void = () => {}) {
  if (!isDailyDigestSlot(now, config.APP_TIMEZONE)) return { saved: false };
  return publishBrief(db, config, now, DAILY_SETTING, await buildDailyDigest(db, config, now), "Resumen de hoy", fetchImpl, log);
}

export async function maybeWeeklyDigest(db: Db, config: AppConfig, now: Date, fetchImpl: typeof fetch = fetch, log: (m: string) => void = () => {}) {
  if (!isWeeklyDigestSlot(now, config.APP_TIMEZONE)) return { saved: false };
  return publishBrief(db, config, now, DIGEST_SETTING, await buildWeeklyDigest(db, config, now), "Resumen semanal", fetchImpl, log);
}

export async function maybeSaturdayPick(db: Db, config: AppConfig, now: Date, fetchImpl: typeof fetch = fetch, log: (m: string) => void = () => {}) {
  if (!isSaturdayPickSlot(now, config.APP_TIMEZONE)) return { saved: false };
  return publishBrief(db, config, now, SATURDAY_SETTING, await buildSaturdayPick(db, config, now), "Artículo destacado", fetchImpl, log);
}
