import "../lib/load-env";
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "./client";
import { closeDb, getDb } from "./client";
import { sources } from "./schema";
import { SOURCE_CATALOG } from "./sources-catalog";

/** Inserta las fuentes que falten. No toca las existentes, salvo los marcadores de la Fase 3 que aún no se habían activado. */
export async function seedSources(db: Db) {
  const rows = SOURCE_CATALOG.map((s) => ({
    key: s.key,
    kind: s.kind,
    platform: s.platform,
    name: s.name,
    url: s.url ?? null,
    category: s.category ?? null,
    official: s.official ?? false,
    enabled: s.enabled ?? true,
    quality: s.quality,
    config: s.config ?? {},
    notes: s.notes ?? null,
  }));
  const inserted = await db.insert(sources).values(rows).onConflictDoNothing().returning({ key: sources.key });
  await upgradePhase3Placeholders(db);
  return inserted.length;
}

/** Activa Reddit y YouTube solo si siguen siendo el marcador original (desactivados y con la nota de la Fase 3). */
async function upgradePhase3Placeholders(db: Db) {
  for (const key of ["reddit", "youtube"] as const) {
    const seed = SOURCE_CATALOG.find((s) => s.key === key);
    if (!seed) continue;
    await db
      .update(sources)
      .set({
        enabled: true,
        config: seed.config ?? {},
        notes: seed.notes ?? null,
        quality: seed.quality,
        url: seed.url ?? null,
        updatedAt: new Date(),
      })
      .where(and(eq(sources.key, key), eq(sources.enabled, false), sql`${sources.notes} ilike '%Fase 3%'`));
  }
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("src/db/seed.ts")) {
  (async () => {
    const n = await seedSources(getDb());
    console.log(`Fuentes insertadas: ${n} (las existentes no se modifican).`);
    await closeDb();
  })().catch(async (err) => {
    console.error(err);
    await closeDb();
    process.exit(1);
  });
}
