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

export const metadata: Metadata = { title: "YouTube" };

export default async function Page() {
  await renderPerRequest();
  await guardDashboard();
  const status = getConnector("youtube")!.status(getConfig());
  if (!status.configured) {
    return (
      <PlannedConnectorPage
        kind="youtube"
        title="YouTube"
        goals={[
          "Vídeos y tutoriales recientes sobre herramientas emergentes.",
          "Velocidad de visualizaciones respecto a la antigüedad del vídeo.",
          "Temas repetidos entre creadores y huecos de contenido.",
        ]}
        limited={["No se miden vídeos ni tutoriales.", "No se detectan huecos de contenido audiovisual."]}
        setup={[
          "Crear una clave de YouTube Data API v3 en Google Cloud (10.000 unidades/día; cada búsqueda cuesta 100).",
          "Definir YOUTUBE_API_KEY en .env.local y, para la web publicada, como secreto de Actions.",
          "La siguiente ejecución del worker buscará las consultas configuradas en la fuente YouTube.",
        ]}
      />
    );
  }
  const { db, tz, now } = appContext();
  if (!db) return <NoDatabase />;
  const data = await webDataset(db, now, 31, ["youtube"]);
  return (
    <>
      <PageHeader title="YouTube" intro="Vídeos y tutoriales recientes, con visualizaciones y enlace al original." />
      <Suspense>
        <WebExplorer data={data} timeZone={tz} generatedAt={now.toISOString()} feed="youtube" />
      </Suspense>
    </>
  );
}
