import { EXCLUDED_TOPICS, SOURCES, type Source } from "./sources.js";
import type { Article, Language, NewsResponse } from "./types.js";

export type Media = { $?: { url?: string; width?: string } };

// Field names match rss-parser's item so the server maps 1:1.
export interface FeedItem {
  title?: string;
  link?: string;
  isoDate?: string;
  contentSnippet?: string;
  content?: string;
  contentEncoded?: string;
  enclosure?: { url?: string; type?: string };
  mediaContent?: Media[];
  mediaThumbnail?: Media[];
}

export type FetchSource = (source: Source) => Promise<FeedItem[]>;

const CACHE_TTL_MS = 10 * 60 * 1000;
interface AllNews {
  articles: Article[];
  failed: Source[];
  fetchedAt: string;
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

function largestMedia(media: Media[] | undefined): string | null {
  const candidates = (media ?? []).filter((m) => isHttpUrl(m.$?.url));
  if (candidates.length === 0) return null;
  const best = candidates.reduce((a, b) => (Number(b.$?.width ?? 0) > Number(a.$?.width ?? 0) ? b : a));
  return best.$?.url ?? null;
}

function firstImgInHtml(html: unknown): string | null {
  if (typeof html !== "string") return null;
  const src = html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1];
  return isHttpUrl(src) ? src : null;
}

function imageOf(item: FeedItem): string | null {
  const thumbnail = largestMedia(item.mediaThumbnail);
  // BBC thumbnails are 240px; their CDN serves larger sizes from the same path.
  const bbcLarge = thumbnail?.replace("/standard/240/", "/standard/800/") ?? null;
  return (
    largestMedia(item.mediaContent) ??
    bbcLarge ??
    (item.enclosure?.type?.startsWith("image/") && isHttpUrl(item.enclosure.url) ? item.enclosure.url : null) ??
    firstImgInHtml(item.contentEncoded) ??
    firstImgInHtml(item.content)
  );
}

function toArticle(item: FeedItem, source: Source): Article | null {
  const title = item.title?.trim();
  const link = item.link?.trim();
  if (!title || !isHttpUrl(link)) return null;
  if (EXCLUDED_TOPICS[source.category]?.some((pattern) => pattern.test(title) || pattern.test(link))) return null;

  const date = item.isoDate ? new Date(item.isoDate) : null;
  const summary = item.contentSnippet?.replace(/\s+/g, " ").trim();

  return {
    id: link,
    title,
    link,
    source: source.name,
    category: source.category,
    language: source.language,
    publishedAt: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
    summary: summary || null,
    image: imageOf(item),
  };
}

export function createNewsService(fetchSource: FetchSource) {
  let cache: { data: AllNews; at: number } | null = null;
  let inFlight: Promise<AllNews> | null = null;
  // Last successful result per feed, so one failing feed keeps its previous stories.
  const lastGood = new Map<string, Article[]>();

  async function fetchArticles(source: Source): Promise<Article[]> {
    const items = await fetchSource(source);
    return items.map((item) => toArticle(item, source)).filter((a): a is Article => a !== null);
  }

  async function fetchAll(): Promise<AllNews> {
    const results = await Promise.allSettled(SOURCES.map(fetchArticles));

    const failed: Source[] = [];
    const byLink = new Map<string, Article>();
    results.forEach((result, i) => {
      const source = SOURCES[i];
      if (result.status === "rejected") {
        console.warn(`Feed failed: ${source.name} (${source.category}) ${source.url}:`, result.reason);
        failed.push(source);
      } else {
        lastGood.set(source.url, result.value);
      }
      for (const article of lastGood.get(source.url) ?? []) {
        if (!byLink.has(article.link)) byLink.set(article.link, article);
      }
    });

    if (byLink.size === 0) throw new Error("All feeds failed");

    const articles = [...byLink.values()].sort(
      (a, b) => (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0),
    );

    return { articles, failed, fetchedAt: new Date().toISOString() };
  }

  async function getAllNews(forceRefresh: boolean): Promise<AllNews> {
    if (!forceRefresh && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.data;
    inFlight ??= fetchAll()
      .then((data) => {
        cache = { data, at: Date.now() };
        return data;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  }

  async function getNews(language: Language, forceRefresh: boolean): Promise<NewsResponse> {
    const all = await getAllNews(forceRefresh);
    return {
      categories: [...new Set(SOURCES.filter((s) => s.language === language).map((s) => s.category))],
      articles: all.articles.filter((a) => a.language === language),
      fetchedAt: all.fetchedAt,
      failedSources: all.failed.filter((s) => s.language === language).map((s) => `${s.name} (${s.category})`),
    };
  }

  return { getNews };
}
