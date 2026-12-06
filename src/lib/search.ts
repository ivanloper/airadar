/** Búsqueda local: acentos y mayúsculas no importan; cada palabra tiene que aparecer. */

export interface SearchSignal {
  slug: string;
  title: string;
  hint: string;
}

export function fold(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function matchesQuery(query: string, ...fields: string[]) {
  const tokens = fold(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const haystack = fold(fields.join(" "));
  return tokens.every((token) => haystack.includes(token));
}
