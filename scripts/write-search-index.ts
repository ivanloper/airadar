/**
 * Índice de señales para la búsqueda de la web estática.
 * Se genera antes de `next build` para no repetir el mismo JSON en cada página.
 */
import { writeFileSync } from "node:fs";
import { closeDb, getDb, isDbConfigured } from "../src/db/client";
import { searchSignals, staticTrendSlugs } from "../src/lib/datasets";
import { getConfig } from "../src/lib/config";

async function main() {
  if (!isDbConfigured()) {
    writeFileSync("public/busqueda.json", JSON.stringify({ signals: [] }));
    return;
  }
  const db = getDb();
  try {
    const { APP_TIMEZONE } = getConfig();
    const allowed = new Set(await staticTrendSlugs(db, new Date(), APP_TIMEZONE));
    const signals = await searchSignals(db, allowed);
    writeFileSync("public/busqueda.json", JSON.stringify({ signals }));
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
