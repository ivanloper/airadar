import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { updateExperiment, updateProfile } from "@/app/actions";
import { getDb } from "@/db/client";
import { experiments, trends } from "@/db/schema";
import { EXPERIMENT_STATUSES, type ExperimentStatus } from "@/pipeline/experiments";
import { loadProfile } from "@/profile";
import { Section } from "./ui";

/** Formularios de Laboratorio. Solo se importa desde el panel de revisión (modo servidor). */
export async function LabDesk() {
  const db = getDb();
  const [profile, rows] = await Promise.all([
    loadProfile(db),
    db
      .select({ trendId: experiments.trendId, status: experiments.status, note: experiments.note, hypothesis: experiments.hypothesis, title: trends.title, slug: trends.slug })
      .from(experiments)
      .innerJoin(trends, eq(trends.id, experiments.trendId))
      .orderBy(sql`case ${experiments.status} when 'propuesto' then 0 when 'autorizado' then 1 when 'hecho' then 2 else 3 end`, desc(trends.score))
      .limit(30),
  ]);

  return (
    <>
      <Section title="Perfil del radar" id="perfil">
        <form action={updateProfile} className="space-y-3">
          <Field name="rol" label="Rol" value={profile.rol} />
          <Field name="prioridades" label="Prioridades (una por línea)" value={profile.prioridades.join("\n")} rows={4} />
          <Field name="usa" label="Herramientas que usa (una por línea)" value={profile.usa.join("\n")} rows={4} />
          <Field name="aprendiendo" label="Aprendiendo (una por línea)" value={profile.aprendiendo.join("\n")} rows={3} />
          <Field name="probadas" label="Probadas (una por línea)" value={profile.probadas.join("\n")} rows={3} />
          <Field name="descartadas" label="Descartadas (una por línea)" value={profile.descartadas.join("\n")} rows={3} />
          <Field name="problemas" label="Problemas a resolver (una por línea)" value={profile.problemas.join("\n")} rows={3} />
          <Field name="presupuesto" label="Presupuesto" value={profile.presupuesto} />
          <button className="rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-bg">Guardar perfil</button>
        </form>
      </Section>
      <Section title="Cola del laboratorio" id="cola-admin">
        {rows.length ? (
          <ul className="space-y-4">
            {rows.map((row) => {
              const status = (row.status in EXPERIMENT_STATUSES ? row.status : "propuesto") as ExperimentStatus;
              return (
                <li key={row.trendId} className="border-b border-line pb-3 last:border-0">
                  <Link href={`/t/${row.slug}`} className="font-medium hover:text-signal">
                    {row.title}
                  </Link>
                  <p className="mt-1 text-sm text-ink-2">{row.hypothesis}</p>
                  <form action={updateExperiment} className="mt-2 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="trendId" value={row.trendId} />
                    <label className="flex flex-col gap-1 text-xs text-ink-2">
                      Estado
                      <select name="status" defaultValue={status} className="h-8 rounded-md border border-line bg-bg px-2 text-sm text-ink">
                        {Object.entries(EXPERIMENT_STATUSES).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs text-ink-2">
                      Nota
                      <input name="note" defaultValue={row.note} maxLength={500} className="h-8 rounded-md border border-line bg-bg px-2 text-sm text-ink" />
                    </label>
                    <button className="h-8 rounded-md border border-line px-3 text-sm hover:bg-surface-2">Guardar</button>
                  </form>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-ink-2">Todavía no hay experimentos propuestos.</p>
        )}
      </Section>
    </>
  );
}

function Field({ name, label, value, rows }: { name: string; label: string; value: string; rows?: number }) {
  const className = "rounded-md border border-line bg-bg px-2 py-1.5 text-sm text-ink";
  return (
    <label className="flex flex-col gap-1 text-xs text-ink-2">
      {label}
      {rows ? <textarea name={name} defaultValue={value} rows={rows} className={className} /> : <input name={name} defaultValue={value} className={className} />}
    </label>
  );
}
