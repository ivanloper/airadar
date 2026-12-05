import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { experiments, trendAnalyses, trends } from "@/db/schema";
import { buildSaturdayPick, buildWeeklyDigest, maybeSaturdayPick, maybeWeeklyDigest } from "@/pipeline/digest";
import { syncExperiments } from "@/pipeline/experiments";
import { buildPrompt } from "@/pipeline/analyze";
import { DEFAULT_PROFILE, profileBlock } from "@/profile";
import { getSetting } from "@/lib/settings";
import { isDailyDigestSlot, isSaturdayPickSlot, isWeeklyDigestSlot, localDateKey } from "@/lib/time";
import { createTestDb, testConfig } from "./helpers";

const friday = new Date("2026-12-04T09:00:00Z"); // viernes 10:00 en Madrid
const ANALYSIS = {
  veredicto: "probar",
  resumen: "Una guía práctica.",
  problema: "Informes manuales.",
  por_que_ahora: "Hay un anuncio oficial.",
  casos_de_uso: ["Auditoría"],
  usuarios: ["Consultores SEO"],
  modelo_negocio: "Servicio.",
  complejidad: "baja",
  riesgos: ["Sin datos propios"],
  experimento_minimo: "Probarlo con un sitio de ejemplo.",
  ideas_contenido: ["Nota"],
  confianza: "media",
  datos_que_faltan: [],
};

let db: Db;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
}, 120_000);
afterAll(async () => close());

describe("perfil", () => {
  it("el perfil va fuera de los datos de las fuentes", () => {
    const prompt = buildPrompt({ titulo: "novedad" }, DEFAULT_PROFILE);
    const perfil = prompt.slice(prompt.indexOf("<perfil>"), prompt.indexOf("</perfil>"));
    const datos = prompt.slice(prompt.indexOf("<datos>"), prompt.indexOf("</datos>"));
    expect(perfil).toContain("Search Console");
    expect(datos).not.toContain("Search Console");
    expect(profileBlock(DEFAULT_PROFILE)).toContain(DEFAULT_PROFILE.rol);
  });
});

describe("resumen semanal", () => {
  it("solo entra el viernes por la mañana", () => {
    expect(isWeeklyDigestSlot(friday, "Europe/Madrid")).toBe(true);
    expect(localDateKey(friday, "Europe/Madrid")).toBe("2026-12-04");
    expect(isWeeklyDigestSlot(new Date("2026-10-22T10:00:00Z"), "Europe/Madrid")).toBe(false);
    expect(isWeeklyDigestSlot(new Date("2026-12-04T16:00:00Z"), "Europe/Madrid")).toBe(false);
    expect(isDailyDigestSlot(new Date("2026-12-02T09:00:00Z"), "Europe/Madrid")).toBe(true);
    expect(isDailyDigestSlot(friday, "Europe/Madrid")).toBe(false);
    expect(isSaturdayPickSlot(new Date("2026-12-05T09:00:00Z"), "Europe/Madrid")).toBe(true);
    expect(isSaturdayPickSlot(friday, "Europe/Madrid")).toBe(false);
  });
});

describe("laboratorio", () => {
  it("propone un experimento y no pisa una decisión ya tomada", async () => {
    const [t] = await db
      .insert(trends)
      .values({
        entityKey: "url:https://e.com/lab",
        slug: "lab-seo",
        kind: "article",
        title: "Guía de indexación",
        primaryUrl: "https://e.com/lab",
        category: "seo-marketing",
        score: 80,
        confidence: 0.7,
        summary: "Resumen.",
        lastSignalAt: friday,
      })
      .returning();
    await db.insert(trendAnalyses).values({
      trendId: t.id,
      provider: "gemini",
      model: "test",
      inputsHash: "h",
      data: ANALYSIS,
    });
    const config = testConfig({ AI_MIN_SCORE: "65" });
    expect((await syncExperiments(db, config, friday)).created).toBe(1);
    await db.update(experiments).set({ status: "autorizado" }).where(eq(experiments.trendId, t.id));
    await db.update(trendAnalyses).set({ data: { ...ANALYSIS, experimento_minimo: "Otra hipótesis." } }).where(eq(trendAnalyses.trendId, t.id));
    await syncExperiments(db, config, friday);
    const [kept] = await db.select().from(experiments).where(eq(experiments.trendId, t.id));
    expect(kept.status).toBe("autorizado");
    expect(kept.hypothesis).toBe("Probarlo con un sitio de ejemplo.");

    await db.update(experiments).set({ status: "propuesto" }).where(eq(experiments.trendId, t.id));
    await db.update(trendAnalyses).set({ data: { ...ANALYSIS, veredicto: "descartar" } }).where(eq(trendAnalyses.trendId, t.id));
    await syncExperiments(db, config, friday);
    const [dropped] = await db.select().from(experiments).where(eq(experiments.trendId, t.id));
    expect(dropped.status).toBe("descartado");

    const text = await buildWeeklyDigest(db, config, friday);
    expect(text).toContain("Guía de indexación");
    expect(text).not.toContain("Para el laboratorio");
    expect((await maybeWeeklyDigest(db, config, friday, fetch, () => {})).saved).toBe(true);
    expect((await maybeWeeklyDigest(db, config, friday, fetch, () => {})).saved).toBe(false);
    expect((await getSetting<{ date: string }>(db, "weekly.digest"))?.date).toBe("2026-12-04");
  });

  it("el sábado destaca un artículo y no lo repite", async () => {
    const saturday = new Date("2026-12-05T09:00:00Z");
    const config = testConfig();
    const text = await buildSaturdayPick(db, config, saturday);
    expect(text).toContain("Guía de indexación");
    expect(text).toContain("Hay un anuncio oficial.");
    expect((await maybeSaturdayPick(db, config, saturday, fetch, () => {})).saved).toBe(true);
    expect((await maybeSaturdayPick(db, config, saturday, fetch, () => {})).saved).toBe(false);
  });
});
