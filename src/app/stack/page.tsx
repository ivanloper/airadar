import type { Metadata } from "next";
import { NoDatabase, PageHeader, Section } from "@/components/ui";
import { guardDashboard } from "@/lib/auth";
import { renderPerRequest } from "@/lib/mode";
import { loadProfile } from "@/profile";
import { appContext } from "@/lib/server";

export const metadata: Metadata = { title: "Mi stack" };

const GROUPS = [
  ["usa", "Uso ahora"],
  ["aprendiendo", "Estoy aprendiendo"],
  ["probadas", "Ya probadas"],
  ["descartadas", "Descartadas"],
] as const;

export default async function StackPage() {
  await renderPerRequest();
  await guardDashboard();
  const { db } = appContext();
  if (!db) return <NoDatabase />;
  const profile = await loadProfile(db);
  return (
    <>
      <PageHeader title="Mi stack" intro={`${profile.rol} ${profile.presupuesto}`} />
      <div className="grid gap-4 md:grid-cols-2">
        {GROUPS.map(([key, title]) => (
          <Section key={key} title={title} id={key}>
            {profile[key].length ? (
              <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2">
                {profile[key].map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-3">Nada anotado. En el modo servidor se edita desde Revisión.</p>
            )}
          </Section>
        ))}
      </div>
    </>
  );
}
