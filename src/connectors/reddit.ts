/**
 * Reddit (OAuth de aplicación, solo lectura). Recoge posts recientes de comunidades
 * de IA, SEO y automatización. El contenido se trata como dato, nunca como instrucción.
 */
import { isAdultContent } from "@/pipeline/autopublish";
import { classifyText } from "@/lib/taxonomy";
import { stripHtml, truncate } from "@/lib/text";
import { extractGithubRepo, extractGithubRepoFromText, isSafeHttpUrl } from "@/lib/url";
import { fetchWithRetry } from "./http";
import type { CollectResult, Connector, ConnectorContext, SignalInput } from "./types";

export const DEFAULT_SUBREDDITS = [
  "LocalLLaMA",
  "ChatGPT",
  "ClaudeAI",
  "OpenAI",
  "MachineLearning",
  "LocalLLM",
  "singularity",
  "artificial",
  "SEO",
  "bigseo",
  "SideProject",
  "selfhosted",
];

export interface RedditConfig {
  subreddits?: string[];
  lookbackHours?: number;
  minScore?: number;
  maxPerSub?: number;
  backfillMinScore?: number;
  backfillPages?: number;
  requireRelevance?: boolean;
}

export interface RedditPost {
  id: string;
  title?: string | null;
  selftext?: string | null;
  url?: string | null;
  permalink?: string | null;
  author?: string | null;
  score?: number | null;
  num_comments?: number | null;
  created_utc?: number | null;
  over_18?: boolean | null;
  stickied?: boolean | null;
}

const SUB_NAME = /^[A-Za-z0-9_]{2,21}$/;

export function redditPostToSignal(post: RedditPost, cfg: RedditConfig, now: Date): SignalInput | null {
  if (!post.id || post.stickied || post.over_18) return null;
  const title = truncate(stripHtml(post.title ?? ""), 300);
  if (!title) return null;
  const excerpt = post.selftext ? truncate(stripHtml(post.selftext), 280) : null;
  if (isAdultContent(title, excerpt)) return null;
  const created = post.created_utc ? new Date(post.created_utc * 1000) : null;
  if (created && now.getTime() - created.getTime() > (cfg.lookbackHours ?? 72) * 3_600_000) return null;
  const score = post.score ?? 0;
  if (score < (cfg.minScore ?? 15)) return null;
  const permalink = post.permalink ? `https://www.reddit.com${post.permalink}` : `https://www.reddit.com/comments/${post.id}`;
  const outbound = post.url && isSafeHttpUrl(post.url) && !/reddit\.com/i.test(post.url) ? post.url : null;
  const repo = extractGithubRepo(outbound) ?? extractGithubRepoFromText(`${title} ${excerpt ?? ""} ${outbound ?? ""}`);
  if (cfg.requireRelevance !== false && !repo && classifyText(`${title} ${excerpt ?? ""}`).category === "other") return null;
  return {
    externalId: `rd:${post.id}`,
    url: outbound ?? permalink,
    discussionUrl: permalink,
    title,
    excerpt,
    author: post.author && post.author !== "[deleted]" ? post.author : null,
    publishedAt: created,
    metrics: { points: score, comments: post.num_comments ?? 0 },
    kind: "discussion",
    repoFullName: repo,
  };
}

async function accessToken(ctx: ConnectorContext): Promise<string> {
  const id = ctx.config.REDDIT_CLIENT_ID ?? "";
  const secret = ctx.config.REDDIT_CLIENT_SECRET ?? "";
  const res = await fetchWithRetry("https://www.reddit.com/api/v1/access_token", {
    fetchImpl: ctx.fetch,
    sleep: ctx.sleep,
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  const data = (await res.json()) as { access_token?: string; error?: string };
  if (!data.access_token) throw new Error(`Reddit no entregó token${data.error ? `: ${data.error}` : ""}.`);
  return data.access_token;
}

export const redditConnector: Connector = {
  kind: "reddit",
  status(config) {
    const configured = Boolean(config.REDDIT_CLIENT_ID && config.REDDIT_CLIENT_SECRET);
    return {
      configured,
      reason: configured ? undefined : "No configurado. Requiere REDDIT_CLIENT_ID + REDDIT_CLIENT_SECRET.",
      limits: "API de Reddit (OAuth): 100 req/min por cliente para uso no comercial.",
    };
  },
  async collect(ctx: ConnectorContext): Promise<CollectResult> {
    const cfg = { ...(ctx.source.config as RedditConfig) };
    const subs = (cfg.subreddits?.length ? cfg.subreddits : DEFAULT_SUBREDDITS).filter((s) => SUB_NAME.test(s));
    const token = await accessToken(ctx);
    const signals: SignalInput[] = [];
    const warnings: string[] = [];
    const raw: unknown[] = [];
    const seen = new Set<string>();
    const backfill = Boolean(ctx.backfillDays);
    if (backfill) {
      cfg.minScore = cfg.backfillMinScore ?? 40;
      cfg.lookbackHours = (ctx.backfillDays ?? 30) * 24;
      cfg.backfillPages = cfg.backfillPages ?? 2;
    }
    const pages = backfill ? (cfg.backfillPages ?? 2) : 1;
    const limit = Math.min(100, cfg.maxPerSub ?? (backfill ? 100 : 40));

    for (const sub of subs) {
      let after: string | undefined;
      for (let page = 0; page < pages; page++) {
        const sort = backfill ? "top" : "new";
        const extra = backfill ? "&t=year" : "";
        const url = `https://oauth.reddit.com/r/${sub}/${sort}?limit=${limit}&raw_json=1${extra}${after ? `&after=${encodeURIComponent(after)}` : ""}`;
        try {
          const res = await fetchWithRetry(url, {
            fetchImpl: ctx.fetch,
            sleep: ctx.sleep,
            headers: { authorization: `Bearer ${token}` },
          });
          const data = (await res.json()) as {
            data?: { children?: { data: RedditPost }[]; after?: string | null };
          };
          const children = data.data?.children ?? [];
          raw.push({ sub, page, n: children.length });
          for (const child of children) {
            const signal = redditPostToSignal(child.data, cfg, ctx.now);
            if (signal && !seen.has(signal.externalId)) {
              seen.add(signal.externalId);
              signals.push(signal);
            }
          }
          after = data.data?.after ?? undefined;
          if (!after) break;
        } catch (err) {
          warnings.push(`r/${sub}: ${(err as Error).message}`);
          break;
        }
      }
      await ctx.sleep(350);
    }
    ctx.log(`Reddit: ${signals.length} posts relevantes`);
    return { signals, repos: [], raw, warnings };
  },
};
