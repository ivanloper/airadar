import type { Metadata } from "next";
import { and, desc, gte, inArray, ne } from "drizzle-orm";
import { notFound } from "next/navigation";
import { TrendRow } from "@/components/trend-row";
import { NoDatabase, PageHeader } from "@/components/ui";
import { trends } from "@/db/schema";
import { guardDashboard } from "@/lib/auth";
import { toLite } from "@/lib/datasets";
import { renderPerRequest } from "@/lib/mode";
import { RADAR_SECTIONS, sectionBySlug, trendInSection } from "@/lib/sections";
import { appContext } from "@/lib/server";

export function generateStaticParams() {
  return RADAR_SECTIONS.map((section) => ({ slug: section.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const section = sectionBySlug((await params).slug);
  return { title: section?.title ?? "Radar" };
}

export default async function SectionPage({ params }: { params: Promise<{ slug: string }> }) {
  await renderPerRequest();
  await guardDashboard();
  const section = sectionBySlug((await params).slug);
  if (!section) notFound();
  const { db } = appContext();
  if (!db) return <NoDatabase />;
  const rows = await db
    .select()
    .from(trends)
    .where(and(ne(trends.status, "archived"), inArray(trends.category, section.categories), gte(trends.score, 45)))
    .orderBy(desc(trends.score))
    .limit(120);
  const list = rows.filter((row) => trendInSection(section, row)).slice(0, 40);
  return (
    <>
      <PageHeader title={section.title} intro={section.intro} />
      {list.length ? (
        <ol>
          {list.map((row, index) => (
            <TrendRow key={row.id} trend={toLite(row)} rank={index + 1} />
          ))}
        </ol>
      ) : (
        <p className="rounded-xl border border-dashed border-line px-5 py-10 text-center text-sm text-ink-2">Todavía no hay piezas en esta sección con puntuación suficiente.</p>
      )}
    </>
  );
}
