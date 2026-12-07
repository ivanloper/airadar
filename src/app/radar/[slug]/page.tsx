import type { Metadata } from "next";
import Link from "next/link";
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
      <p className="kicker mb-3">{section.slug === "seo" || section.slug === "geo" || section.slug === "marketing" ? "Search intelligence" : "Radar"}</p>
      <PageHeader title={section.title} intro={section.intro} />
      {list.length ? (
        <>
          <article className="mb-8 border-y border-line py-5">
            <p className="kicker">Ficha destacada</p>
            <h2 className="mt-2 text-2xl font-semibold">
              <Link href={`/t/${list[0].slug}`} className="hover:text-signal">
                {list[0].title}
              </Link>
            </h2>
            {list[0].summary && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-2">{list[0].summary}</p>}
          </article>
          <ol>
            {list.slice(1).map((row, index) => (
              <TrendRow key={row.id} trend={toLite(row)} rank={index + 1} />
            ))}
          </ol>
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-line px-5 py-10 text-center text-sm text-ink-2">Todavía no hay piezas en esta sección con puntuación suficiente.</p>
      )}
    </>
  );
}
