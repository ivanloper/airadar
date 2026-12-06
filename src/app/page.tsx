import Link from "next/link";
import { Suspense } from "react";
import { OverviewView } from "@/components/overview-view";
import { SignalMap } from "@/components/signal-map";
import { RelTime } from "@/components/rel-time";
import { NoDatabase } from "@/components/ui";
import { guardDashboard } from "@/lib/auth";
import { overviewDataset } from "@/lib/datasets";
import { renderPerRequest } from "@/lib/mode";
import { appContext } from "@/lib/server";

export default async function OverviewPage() {
  await renderPerRequest();
  await guardDashboard();
  const { db, tz, now } = appContext();
  if (!db) return <NoDatabase />;
  const data = await overviewDataset(db, now, tz);

  return (
    <>
      <header className="mb-8 max-w-3xl">
        <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.16em] text-signal">Signal intelligence</p>
        <h1 className="display text-4xl font-semibold sm:text-5xl">Tu inteligencia, en movimiento.</h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-2 sm:text-lg">
          La tecnología que importa. Las oportunidades que merecen tu atención, con evidencias y sin popularidad inflada.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link href="/github" className="inline-flex h-11 items-center rounded-xl bg-signal px-5 text-sm font-semibold text-on-signal hover:opacity-90">
            Explorar repositorios
          </Link>
          <Link href="/oportunidades" className="inline-flex h-11 items-center rounded-xl border border-line bg-surface px-5 text-sm font-semibold hover:border-ink-3">
            Ver oportunidades
          </Link>
          <span className="text-sm text-ink-3">
            {data.kpi.lastRun ? <RelTime date={data.kpi.lastRun} prefix="Actualizado " timeZone={tz} /> : "Sin ejecuciones todavía"}
          </span>
        </div>
      </header>
      <SignalMap />
      <Suspense>
        <OverviewView data={data} timeZone={tz} generatedAt={now.toISOString()} />
      </Suspense>
    </>
  );
}
