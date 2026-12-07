import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { DownloadText } from "@/components/download-text";
import { NoDatabase, PageHeader, Section } from "@/components/ui";
import { experiments, trendAnalyses, trends } from "@/db/schema";
import { guardDashboard } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { DAILY_SETTING, DIGEST_SETTING, SATURDAY_SETTING, type StoredDigest } from "@/pipeline/digest";
import { REPORT_SETTING, type StoredReport } from "@/pipeline/report";
import { EXPERIMENT_STATUSES, type ExperimentStatus } from "@/pipeline/experiments";
import { parseAnalysis, VERDICTS } from "@/pipeline/analyze";
import { loadProfile } from "@/profile";
import { renderPerRequest } from "@/lib/mode";
import { appContext } from "@/lib/server";

export const metadata: Metadata = { title: "Laboratorio" };

const STATUS_ORDER = sql`case ${experiments.status} when 'propuesto' then 0 when 'autorizado' then 1 when 'hecho' then 2 else 3 end`;

export default async function LabPage() {
  await renderPerRequest();
  await guardDashboard();
  const { db } = appContext();
  if (!db) return <NoDatabase />;
  const [profile, digest, daily, saturday, report, rows] = await Promise.all([
    loadProfile(db),
    getSetting<StoredDigest>(db, DIGEST_SETTING),
    getSetting<StoredDigest>(db, DAILY_SETTING),
    getSetting<StoredDigest>(db, SATURDAY_SETTING),
    getSetting<StoredReport>(db, REPORT_SETTING),
    db
      .select({ e: experiments, title: trends.title, slug: trends.slug, score: trends.score, analysis: trendAnalyses.data })
      .from(experiments)
      .innerJoin(trends, eq(trends.id, experiments.trendId))
      .leftJoin(trendAnalyses, eq(trendAnalyses.trendId, trends.id))
      .orderBy(STATUS_ORDER, desc(trends.score)),
  ]);

  return (
    <>
      <p className="kicker mb-3">AI Radar Lab</p>
      <PageHeader
        title="Laboratorio"
        intro="Experimentos que merecen una prueba corta. Aquí no se ejecuta nada. En el modo servidor, la decisión se anota en Revisión."
      />
      <div className="space-y-6">
        {report?.text && (
          <Section title="Informe" id="informe" action={<DownloadText filename={`informe-${report.at.slice(0, 10)}.md`} text={report.text} label="Descargar Markdown" />}>
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink-2">{report.text}</pre>
          </Section>
        )}
        {daily?.text && (
          <Section title={`Hoy · ${daily.date}`} id="hoy">
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink-2">{daily.text}</pre>
          </Section>
        )}
        {saturday?.text && (
          <Section title={`Artículo destacado · ${saturday.date}`} id="sabado">
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink-2">{saturday.text}</pre>
          </Section>
        )}
        {digest?.text && (
          <Section title={`Resumen del ${digest.date}`} id="digest">
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink-2">{digest.text}</pre>
          </Section>
        )}
        <Section title="Para quién se prioriza" id="perfil">
          <p className="text-sm text-ink-2">{profile.rol}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-2">
            {profile.prioridades.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-ink-3">{profile.presupuesto}</p>
        </Section>
        <Section title={`Cola (${rows.length})`} id="cola">
          {rows.length ? (
            <ul className="space-y-4">
              {rows.map(({ e, title, slug, score, analysis }) => {
                const verdict = parseAnalysis(analysis)?.veredicto;
                const status = (e.status in EXPERIMENT_STATUSES ? e.status : "propuesto") as ExperimentStatus;
                return (
                  <li key={e.trendId} className="border-b border-line pb-4 last:border-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <Link href={`/t/${slug}`} className="text-base font-semibold hover:text-signal">
                        {title}
                      </Link>
                      <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-3">
                        {EXPERIMENT_STATUSES[status]}
                        {verdict ? ` · ${VERDICTS[verdict]}` : ""} · {Math.round(score)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-ink-2">{e.hypothesis}</p>
                    {e.note && <p className="mt-1 text-sm text-ink-3">{e.note}</p>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-ink-2">
              Cuando una tendencia supere el umbral y el análisis recomiende probarla o aprenderla, aparecerá aquí con su experimento mínimo.
            </p>
          )}
        </Section>
      </div>
    </>
  );
}
