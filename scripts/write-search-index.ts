/**
 * Índice de señales para la búsqueda de la web estática.
 * Se genera antes de `next build` para no repetir el mismo JSON en cada página.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { closeDb, getDb, isDbConfigured } from "../src/db/client";
import { searchSignals, staticTrendSlugs } from "../src/lib/datasets";
import { getConfig } from "../src/lib/config";

function writeIndex(signals: unknown[]) {
  mkdirSync("public", { recursive: true });
  writeFileSync("public/busqueda.json", JSON.stringify({ signals }));
}

async function main() {
  if (!isDbConfigured()) {
    writeIndex([]);
    return;
  }
  const db = getDb();
  try {
    const { APP_TIMEZONE } = getConfig();
    const allowed = new Set(await staticTrendSlugs(db, new Date(), APP_TIMEZONE));
    const signals = await searchSignals(db, allowed);
    writeIndex(signals);
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
