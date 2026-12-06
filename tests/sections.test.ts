import { describe, expect, it } from "vitest";
import { sectionBySlug, trendInSection } from "@/lib/sections";

describe("secciones del radar", () => {
  it("GEO solo entra si el texto habla de búsqueda generativa", () => {
    const geo = sectionBySlug("geo")!;
    expect(trendInSection(geo, { category: "seo-marketing", title: "Core update de marzo", summary: "" })).toBe(false);
    expect(trendInSection(geo, { category: "seo-marketing", title: "Cómo aparecer en AI Overviews", summary: "" })).toBe(true);
    expect(trendInSection(geo, { category: "agents", title: "AI Overviews", summary: "" })).toBe(false);
  });

  it("infra acepta automatización sin un patrón extra", () => {
    const infra = sectionBySlug("infra")!;
    expect(trendInSection(infra, { category: "automation", title: "n8n self-hosted", summary: "" })).toBe(true);
  });
});
