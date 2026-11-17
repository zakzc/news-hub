import Parser from "rss-parser";
import { EXCLUDED_TOPICS, SOURCES, type Source } from "./sources.js";
import type { Article, Language, NewsResponse } from "./types.js";

type Media = { $?: { url?: string; width?: string } };
type CustomItem = {
  mediaContent?: Media[];
  mediaThumbnail?: Media[];
  contentEncoded?: string;
};

const parser = new Parser<Record<string, unknown>, CustomItem>({
  timeout: 10_000,
  headers: { "User-Agent": "NewsHub/1.0 (personal news reader)" },
  customFields: {
    item: [
      ["media:content", "mediaContent", { keepArray: true }],
      ["media:thumbnail", "mediaThumbnail", { keepArray: true }],
      ["content:encoded", "contentEncoded"],
    ],
  },
});

const CACHE_TTL_MS = 10 * 60 * 1000;
interface AllNews {
  articles: Article[];
  failed: Source[];
  fetchedAt: string;
}

let cache: { data: AllNews; at: number } | null = null;
let inFlight: Promise<AllNews> | null = null;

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

function imageOf(item: Parser.Item & CustomItem): string | null {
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

function toArticle(item: Parser.Item & CustomItem, source: Source): Article | null {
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

async function fetchSource(source: Source): Promise<Article[]> {
  const feed = await parser.parseURL(source.url);
  return (feed.items ?? []).map((item) => toArticle(item, source)).filter((a): a is Article => a !== null);
}

async function fetchAll(): Promise<AllNews> {
  const results = await Promise.allSettled(SOURCES.map(fetchSource));

  const failed: Source[] = [];
  const byLink = new Map<string, Article>();
  results.forEach((result, i) => {
    const source = SOURCES[i];
    if (result.status === "rejected") {
      console.warn(`Feed failed: ${source.name} (${source.category}) ${source.url}:`, result.reason);
      failed.push(source);
      return;
    }
    for (const article of result.value) {
      if (!byLink.has(article.link)) byLink.set(article.link, article);
    }
  });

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

export async function getNews(language: Language, forceRefresh: boolean): Promise<NewsResponse> {
  const all = await getAllNews(forceRefresh);
  return {
    categories: [...new Set(SOURCES.filter((s) => s.language === language).map((s) => s.category))],
    articles: all.articles.filter((a) => a.language === language),
    fetchedAt: all.fetchedAt,
    failedSources: all.failed.filter((s) => s.language === language).map((s) => `${s.name} (${s.category})`),
  };
}
