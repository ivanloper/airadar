import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { experiments, settings, trends } from "@/db/schema";
import { refreshReport } from "@/pipeline/report";
import { DEFAULT_WEIGHTS, type FactorKey } from "@/lib/scoring";
import { getSetting } from "@/lib/settings";
import { learnWeights, type WeightSample } from "@/lib/weights";
import { createTestDb, testConfig } from "./helpers";

const flat = (utility: number): WeightSample["factors"] => ({
  utility,
  novelty: 0.4,
  commercial: 0.4,
  adoption: 0.4,
  maturity: 0.4,
  relevance: 0.4,
});

function pack(hecho: number, descartado: number, high = 0.95, low = 0.1): WeightSample[] {
  return [
    ...Array.from({ length: hecho }, () => ({ status: "hecho" as const, factors: flat(high) })),
    ...Array.from({ length: descartado }, () => ({ status: "descartado" as const, factors: flat(low) })),
  ];
}

describe("learnWeights", () => {
  it("no toca los pesos sin contraste suficiente", () => {
    expect(learnWeights({ ...DEFAULT_WEIGHTS }, pack(4, 3))).toBeNull();
    expect(learnWeights({ ...DEFAULT_WEIGHTS }, pack(8, 0))).toBeNull();
  });

  it("sube el factor que distingue lo hecho y mantiene la suma en 100", () => {
    const learned = learnWeights({ ...DEFAULT_WEIGHTS }, pack(4, 4));
    expect(learned).not.toBeNull();
    expect(learned!.weights.utility).toBeGreaterThan(DEFAULT_WEIGHTS.utility);
    expect(Object.values(learned!.weights).reduce((a, b) => a + b, 0)).toBe(100);
    expect(learned!.note).toMatch(/4 pruebas hechas y 4 descartadas/);
    for (const key of Object.keys(DEFAULT_WEIGHTS) as FactorKey[]) {
      expect(Math.abs(learned!.weights[key] - DEFAULT_WEIGHTS[key])).toBeLessThanOrEqual(2);
    }
  });
});

describe("informe", () => {
  let db: Db;
  let close: () => Promise<void>;
  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  }, 120_000);
  afterAll(async () => close());

  it("guarda el informe y aplica el ajuste una sola vez para las mismas decisiones", async () => {
    const breakdown = { factors: Object.fromEntries((Object.keys(DEFAULT_WEIGHTS) as FactorKey[]).map((k) => [k, { value: 0.4 }])) };
    for (let i = 0; i < 8; i++) {
      const [t] = await db
        .insert(trends)
        .values({
          entityKey: `url:https://e.com/${i}`,
          slug: `t-${i}`,
          kind: "article",
          title: `T${i}`,
          primaryUrl: `https://e.com/${i}`,
          score: 80,
          confidence: 0.6,
          summary: "s",
          breakdown: { ...breakdown, factors: { ...breakdown.factors, utility: { value: i < 4 ? 0.95 : 0.1 } } },
        })
        .returning();
      await db.insert(experiments).values({ trendId: t.id, hypothesis: "Probar.", status: i < 4 ? "hecho" : "descartado" });
    }
    const config = testConfig();
    const now = new Date("2026-12-04T09:00:00Z");
    expect((await refreshReport(db, config, now, () => {})).adjusted).toBe(true);
    const saved = await getSetting<{ utility: number }>(db, "scoring.weights");
    expect(saved?.utility).toBeGreaterThan(DEFAULT_WEIGHTS.utility);
    expect((await refreshReport(db, config, now, () => {})).adjusted).toBe(false);
    const report = await getSetting<{ text: string }>(db, "report.latest");
    expect(report?.text).toMatch(/4 hechas, 4 descartadas/);
    const weightsRow = await db.select().from(settings).where(eq(settings.key, "scoring.weights"));
    expect(weightsRow).toHaveLength(1);
  });
});
