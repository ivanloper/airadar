import type { Metadata } from "next";
import { Suspense } from "react";
import { getConnector } from "@/connectors/registry";
import { PlannedConnectorPage } from "@/components/planned-connector";
import { NoDatabase, PageHeader } from "@/components/ui";
import { WebExplorer } from "@/components/web-explorer";
import { guardDashboard } from "@/lib/auth";
import { getConfig } from "@/lib/config";
import { webDataset } from "@/lib/datasets";
import { renderPerRequest } from "@/lib/mode";
import { appContext } from "@/lib/server";

export const metadata: Metadata = { title: "Reddit" };

export default async function Page() {
  await renderPerRequest();
  await guardDashboard();
  const status = getConnector("reddit")!.status(getConfig());
  if (!status.configured) {
    return (
      <PlannedConnectorPage
        kind="reddit"
        title="Reddit"
        goals={[
          "Herramientas recomendadas repetidamente en comunidades de IA, SEO y automatización.",
          "Problemas que los usuarios describen de forma parecida y aún no resuelven.",
          "Debates que revelan fricciones reales de adopción.",
        ]}
        limited={["No se detectan necesidades ni problemas recurrentes de comunidades.", "Las oportunidades no incluyen evidencias de Reddit."]}
        setup={[
          "Crear una aplicación en reddit.com/prefs/apps (tipo «script» o «web app») y revisar las condiciones de uso de datos de Reddit.",
          "Definir REDDIT_CLIENT_ID y REDDIT_CLIENT_SECRET en .env.local y, para la web publicada, como secretos de Actions.",
          "La siguiente ejecución del worker recogerá las comunidades configuradas en la fuente Reddit.",
        ]}
      />
    );
  }
  const { db, tz, now } = appContext();
  if (!db) return <NoDatabase />;
  const data = await webDataset(db, now, 31, ["reddit"]);
  return (
    <>
      <PageHeader title="Reddit" intro="Debates y recomendaciones de comunidades de IA, SEO y automatización, enlazados a su hilo." />
      <Suspense>
        <WebExplorer data={data} timeZone={tz} generatedAt={now.toISOString()} feed="reddit" />
      </Suspense>
    </>
  );
}
