import type { Category } from "./taxonomy";

export interface RadarSection {
  slug: string;
  title: string;
  intro: string;
  categories: Category[];
  /** Si existe, el título o el resumen tienen que coincidir además de la categoría. */
  pattern?: RegExp;
}

export const RADAR_SECTIONS: RadarSection[] = [
  {
    slug: "modelos",
    title: "Modelos",
    intro: "Modelos, APIs y investigación. La ficha no recomienda cambiar de modelo sin una prueba en una tarea tuya.",
    categories: ["models-research", "llm-apps"],
  },
  {
    slug: "agentes",
    title: "Agentes y harness",
    intro: "Agentes de código, skills y harness. Se compara el conjunto, no solo el modelo.",
    categories: ["agents", "agent-skills"],
  },
  {
    slug: "mcp",
    title: "MCP y skills",
    intro: "Servidores MCP, skills e integraciones. La ficha dice qué problema resuelven y cuál es el experimento mínimo.",
    categories: ["mcp", "agent-skills"],
  },
  {
    slug: "seo",
    title: "SEO",
    intro: "SEO técnico, marketing de búsqueda y fuentes oficiales. Search Central entra por el feed de Google.",
    categories: ["seo-marketing"],
  },
  {
    slug: "geo",
    title: "GEO y AEO",
    intro: "Visibilidad en respuestas generativas: AI Overviews, AI Mode y buscadores con IA. Si no hay coincidencia, la lista sale vacía: no se inventan técnicas.",
    categories: ["seo-marketing", "content", "llm-apps"],
    pattern: /geo|\baeo\b|ai overview|ai overviews|ai mode|perplexity|citabilidad|generativ/i,
  },
  {
    slug: "diseno",
    title: "Diseño y CRO",
    intro: "Interfaz, UX, CRO y landings cuando el título o el resumen lo dicen.",
    categories: ["content", "devtools", "seo-marketing"],
    pattern: /diseño|design|ux|cro|landing|figma|interfaz|interfaz/i,
  },
  {
    slug: "marketing",
    title: "Marketing y contenido",
    intro: "Contenido, SEO y marketing. Las ideas de contenido están en la ficha cuando hay análisis.",
    categories: ["seo-marketing", "content"],
  },
  {
    slug: "infra",
    title: "Automatización e infraestructura",
    intro: "Automatización, datos e infraestructura. Se prioriza lo mantenible y con poco coste fijo.",
    categories: ["automation", "data-infra"],
  },
];

export function sectionBySlug(slug: string) {
  return RADAR_SECTIONS.find((section) => section.slug === slug);
}

export function trendInSection(section: RadarSection, trend: { category: string; title: string; summary: string }) {
  if (!section.categories.includes(trend.category as Category)) return false;
  if (!section.pattern) return true;
  return section.pattern.test(`${trend.title}\n${trend.summary}`);
}
