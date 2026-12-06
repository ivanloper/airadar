import { describe, expect, it } from "vitest";
import { matchesQuery } from "@/lib/search";

describe("búsqueda", () => {
  it("ignora acentos y exige todas las palabras", () => {
    expect(matchesQuery("visión geo", "Visión GEO en AI Overviews")).toBe(true);
    expect(matchesQuery("diseno", "Diseño de landings")).toBe(true);
    expect(matchesQuery("visión modelos", "Visión GEO en AI Overviews")).toBe(false);
    expect(matchesQuery("   ", "cualquier cosa")).toBe(true);
  });
});
