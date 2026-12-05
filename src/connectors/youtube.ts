/**
 * YouTube Data API v3. Cada búsqueda cuesta 100 unidades (10.000/día en el plan gratis).
 * Una ejecución normal hace una página por consulta; la recarga histórica página hacia atrás con tope.
 */
import { isAdultContent } from "@/pipeline/autopublish";
import { classifyText } from "@/lib/taxonomy";
import { stripHtml, truncate } from "@/lib/text";
import { extractGithubRepo, extractGithubRepoFromText, isSafeHttpUrl } from "@/lib/url";
import { fetchWithRetry } from "./http";
import type { CollectResult, Connector, ConnectorContext, SignalInput } from "./types";

export const DEFAULT_YT_QUERIES = [
  "open source AI agent",
  "MCP server tutorial",
  "Claude Code",
  "local LLM",
  "AI SEO tool",
  "cursor IDE AI",
];

export interface YoutubeConfig {
  queries?: string[];
  lookbackHours?: number;
  maxPerQuery?: number;
  minViews?: number;
  backfillPages?: number;
  requireRelevance?: boolean;
}

export interface YtVideo {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    publishedAt?: string;
  };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
}

function num(v: string | undefined) {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function youtubeVideoToSignal(video: YtVideo, cfg: YoutubeConfig): SignalInput | null {
  const sn = video.snippet;
  const title = truncate(stripHtml(sn?.title ?? ""), 300);
  if (!video.id || !title) return null;
  const description = stripHtml(sn?.description ?? "");
  const excerpt = description ? truncate(description, 280) : null;
  if (isAdultContent(title, excerpt)) return null;
  const views = num(video.statistics?.viewCount);
  if (views < (cfg.minViews ?? 100)) return null;
  const repo = extractGithubRepoFromText(`${title}\n${description}`);
  if (cfg.requireRelevance !== false && !repo && classifyText(`${title} ${excerpt ?? ""}`).category === "other") return null;
  const videoUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`;
  const outbound = description.match(/https?:\/\/[^\s)]+/)?.[0];
  const safeOutbound = outbound && isSafeHttpUrl(outbound) && !/youtu\.?be/i.test(outbound) ? outbound : null;
  const linked = repo ?? extractGithubRepo(safeOutbound);
  return {
    externalId: `yt:${video.id}`,
    url: linked ? `https://github.com/${linked}` : (safeOutbound ?? videoUrl),
    discussionUrl: videoUrl,
    title,
    excerpt,
    author: sn?.channelTitle ? truncate(sn.channelTitle, 200) : null,
    publishedAt: sn?.publishedAt ? new Date(sn.publishedAt) : null,
    metrics: { views, points: num(video.statistics?.likeCount), comments: num(video.statistics?.commentCount) },
    kind: /tutorial|how to|guía|guide/i.test(title) ? "article" : "discussion",
    repoFullName: linked,
  };
}

async function youtubeGet(ctx: ConnectorContext, path: string): Promise<unknown> {
  const key = ctx.config.YOUTUBE_API_KEY ?? "";
  const url = `https://www.googleapis.com/youtube/v3/${path}${path.includes("?") ? "&" : "?"}key=${encodeURIComponent(key)}`;
  const res = await fetchWithRetry(url, { fetchImpl: ctx.fetch, sleep: ctx.sleep });
  return res.json();
}

export const youtubeConnector: Connector = {
  kind: "youtube",
  status(config) {
    const configured = Boolean(config.YOUTUBE_API_KEY);
    return {
      configured,
      reason: configured ? undefined : "No configurado. Requiere YOUTUBE_API_KEY.",
      limits: "YouTube Data API v3: 10.000 unidades/día (una búsqueda = 100). Una ejecución normal usa unas 600.",
    };
  },
  async collect(ctx: ConnectorContext): Promise<CollectResult> {
    const cfg = { ...(ctx.source.config as YoutubeConfig) };
    const queries = (cfg.queries?.length ? cfg.queries : DEFAULT_YT_QUERIES).slice(0, 8);
    const signals: SignalInput[] = [];
    const warnings: string[] = [];
    const raw: unknown[] = [];
    const ids = new Set<string>();
    const backfill = Boolean(ctx.backfillDays);
    const pages = backfill ? Math.min(4, cfg.backfillPages ?? 3) : 1;
    const maxResults = Math.min(25, cfg.maxPerQuery ?? 15);
    const lookbackMs = backfill ? (ctx.backfillDays ?? 30) * 86_400_000 : (cfg.lookbackHours ?? 72) * 3_600_000;
    const publishedAfter = new Date(ctx.now.getTime() - lookbackMs);

    let quotaHit = false;
    for (const q of queries) {
      let pageToken = "";
      for (let page = 0; page < pages && !quotaHit; page++) {
        const params = new URLSearchParams({
          part: "snippet",
          type: "video",
          order: "date",
          maxResults: String(maxResults),
          q: q.slice(0, 120),
          publishedAfter: publishedAfter.toISOString(),
        });
        if (pageToken) params.set("pageToken", pageToken);
        try {
          const data = (await youtubeGet(ctx, `search?${params}`)) as {
            items?: { id?: { videoId?: string }; snippet?: { publishedAt?: string } }[];
            nextPageToken?: string;
          };
          const items = data.items ?? [];
          raw.push({ q, page, n: items.length });
          for (const item of items) {
            const id = item.id?.videoId;
            if (id) ids.add(id);
          }
          pageToken = data.nextPageToken ?? "";
          if (!pageToken) break;
        } catch (err) {
          const msg = (err as Error).message;
          warnings.push(`«${q}»: ${msg}`);
          if (/quota/i.test(msg)) quotaHit = true;
          break;
        }
      }
      await ctx.sleep(200);
      if (quotaHit) break;
    }

    const idList = [...ids];
    for (let i = 0; i < idList.length && !quotaHit; i += 50) {
      const part = idList.slice(i, i + 50);
      try {
        const data = (await youtubeGet(ctx, `videos?part=snippet,statistics&id=${part.join(",")}`)) as { items?: YtVideo[] };
        for (const video of data.items ?? []) {
          const signal = youtubeVideoToSignal(video, cfg);
          if (signal) signals.push(signal);
        }
      } catch (err) {
        const msg = (err as Error).message;
        warnings.push(`vídeos: ${msg}`);
        if (/quota/i.test(msg)) quotaHit = true;
      }
    }
    ctx.log(`YouTube: ${signals.length} vídeos relevantes (${idList.length} candidatos)`);
    return { signals, repos: [], raw, warnings };
  },
};
