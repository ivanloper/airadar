/**
 * Ajuste de pesos a partir de decisiones reales del laboratorio.
 * Hace falta contraste (algo hecho y algo descartado) y al menos 8 decisiones.
 * Cada factor se mueve como mucho 2 puntos. Lo que sube se resta de factores que no
 * distinguieron, para que el total siga en 100.
 */
import { DEFAULT_WEIGHTS, FACTOR_LABELS, type FactorKey, type Weights } from "./scoring";

export const MIN_DECISIONS = 8;
const KEYS = Object.keys(DEFAULT_WEIGHTS) as FactorKey[];

export interface WeightSample {
  status: "hecho" | "descartado";
  factors: Partial<Record<FactorKey, number>>;
}

function avg(xs: number[]) {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** null si todavía no hay contraste suficiente o el ajuste no cambia los pesos. */
export function learnWeights(weights: Weights, samples: WeightSample[]): { weights: Weights; note: string } | null {
  const good = samples.filter((s) => s.status === "hecho");
  const bad = samples.filter((s) => s.status === "descartado");
  if (good.length + bad.length < MIN_DECISIONS || !good.length || !bad.length) return null;

  const deltas = {} as Record<FactorKey, number>;
  const shifted: Weights = { ...weights };
  for (const key of KEYS) {
    deltas[key] = avg(good.map((s) => s.factors[key] ?? 0)) - avg(bad.map((s) => s.factors[key] ?? 0));
    const shift = Math.max(-2, Math.min(2, Math.round(deltas[key] * 4)));
    if (shift) shifted[key] = Math.max(5, Math.min(40, weights[key] + shift));
  }

  let excess = KEYS.reduce((a, k) => a + shifted[k], 0) - 100;
  for (let guard = 0; excess !== 0 && guard < 30; guard++) {
    const pool = KEYS.filter((k) => (excess > 0 ? deltas[k] <= 0 : deltas[k] >= 0) && (excess > 0 ? shifted[k] > 5 : shifted[k] < 40));
    const pickFrom = pool.length ? pool : KEYS.filter((k) => (excess > 0 ? shifted[k] > 5 : shifted[k] < 40));
    if (!pickFrom.length) break;
    pickFrom.sort((a, b) => (excess > 0 ? shifted[b] - shifted[a] : shifted[a] - shifted[b]));
    shifted[pickFrom[0]] += excess > 0 ? -1 : 1;
    excess += excess > 0 ? -1 : 1;
  }

  const changed = KEYS.filter((k) => shifted[k] !== weights[k]);
  if (!changed.length || KEYS.reduce((a, k) => a + shifted[k], 0) !== 100) return null;
  const detail = changed.map((k) => `${FACTOR_LABELS[k]} ${weights[k]} → ${shifted[k]}`).join(", ");
  return {
    weights: shifted,
    note: `Con ${good.length} pruebas hechas y ${bad.length} descartadas: ${detail}.`,
  };
}
