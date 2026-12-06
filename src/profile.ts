/**
 * Perfil de quien usa el radar. El archivo es el valor por defecto (también en GitHub Pages).
 * En el modo servidor, el administrador puede guardarlo en ajustes y ese valor prevalece.
 */
import { z } from "zod";
import type { Db } from "@/db/client";
import { getSetting } from "@/lib/settings";
import { sha256, stableStringify } from "@/lib/text";

const list = (max: number, item: number) => z.array(z.string().trim().min(1).max(item)).max(max);

export const profileSchema = z.object({
  rol: z.string().trim().min(1).max(300),
  prioridades: list(8, 120),
  usa: list(24, 60),
  aprendiendo: list(16, 60).default([]),
  probadas: list(16, 60).default([]),
  descartadas: list(12, 60),
  problemas: list(8, 160),
  presupuesto: z.string().trim().min(1).max(300),
});
export type UserProfile = z.infer<typeof profileSchema>;

export const PROFILE_SETTING = "user.profile";

export const DEFAULT_PROFILE: UserProfile = {
  rol: "Consultor de marketing y SEO: técnico, on page, off page, analítica y estrategia.",
  prioridades: [
    "SEO técnico y actualizaciones de Google",
    "Visibilidad en buscadores con IA (GEO, AI Overviews, AI Mode)",
    "Agentes, MCP y skills que automaticen trabajo real",
    "Open source mantenible antes que otra suscripción",
  ],
  usa: ["Google Search Console", "GA4", "Looker Studio", "WordPress", "Claude", "Cursor", "GitHub", "PostgreSQL", "Docker"],
  aprendiendo: [],
  probadas: [],
  descartadas: [],
  problemas: [
    "Auditorías SEO e informes que todavía se hacen a mano",
    "Elegir agentes y harness sin probarlos en una tarea propia",
    "Saber qué herramienta merece tiempo y cuál es ruido",
  ],
  presupuesto: "Preferir gratis u open source. Evitar suscripciones que no sustituyan trabajo real.",
};

export function profileFingerprint(profile: UserProfile) {
  return sha256(stableStringify(profile)).slice(0, 12);
}

/** Texto fijo del perfil. Va fuera de <datos>: no es contenido de las fuentes. */
export function profileBlock(profile: UserProfile) {
  const line = (label: string, items: string[]) => (items.length ? `${label}: ${items.join("; ")}.` : "");
  return [
    `Rol: ${profile.rol}`,
    line("Prioridades", profile.prioridades),
    line("Ya usa", profile.usa),
    line("Ha descartado", profile.descartadas),
    line("Problemas que quiere resolver", profile.problemas),
    `Presupuesto: ${profile.presupuesto}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function loadProfile(db: Db): Promise<UserProfile> {
  const saved = profileSchema.safeParse(await getSetting<unknown>(db, PROFILE_SETTING));
  return saved.success ? saved.data : DEFAULT_PROFILE;
}
