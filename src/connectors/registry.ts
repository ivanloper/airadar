import type { AppConfig } from "@/lib/config";
import { githubConnector } from "./github";
import { hackerNewsConnector } from "./hackernews";
import { redditConnector } from "./reddit";
import { rssConnector } from "./rss";
import { youtubeConnector } from "./youtube";
import type { Connector, ConnectorStatus } from "./types";

/** Conectores aún sin implementar: aparecen en la interfaz como no configurados. */
function planned(kind: string, envVars: string[], limits: string, needs: string): Connector {
  return {
    kind,
    status(config: AppConfig): ConnectorStatus {
      const has = envVars.every((v) => Boolean(config[v as keyof AppConfig]));
      return {
        configured: false,
        reason: has
          ? "Credenciales detectadas, pero este conector todavía no está implementado."
          : `No configurado. Requiere ${envVars.join(" + ")}. ${needs}`,
        limits,
      };
    },
    async collect() {
      throw new Error(`El conector ${kind} todavía no está implementado.`);
    },
  };
}

export const CONNECTORS: Record<string, Connector> = {
  github: githubConnector,
  rss: rssConnector,
  hackernews: hackerNewsConnector,
  x: planned(
    "x",
    ["X_BEARER_TOKEN"],
    "API oficial de X: el nivel gratuito no permite lectura útil; la búsqueda requiere un plan de pago (coste variable).",
    "Sin él no se detectan conversaciones ni cuentas relevantes de X.",
  ),
  reddit: redditConnector,
  youtube: youtubeConnector,
};

export function getConnector(kind: string): Connector | undefined {
  return CONNECTORS[kind];
}
