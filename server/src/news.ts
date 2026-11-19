import Parser from "rss-parser";
import { SOURCES, type Source } from "./sources.js";
import type { Article, NewsLanguage, NewsResponse } from "./types.js";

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
const cache = new Map<NewsLanguage, { data: NewsResponse; at: number }>();
const inFlight = new Map<NewsLanguage, Promise<NewsResponse>>();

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

  const date = item.isoDate ? new Date(item.isoDate) : null;
  const summary = item.contentSnippet?.replace(/\s+/g, " ").trim();

  return {
    id: link,
    title,
    link,
    source: source.name,
    category: source.category,
    publishedAt: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
    summary: summary || null,
    image: imageOf(item),
  };
}

async function fetchSource(source: Source): Promise<Article[]> {
  const feed = await parser.parseURL(source.url);
  return (feed.items ?? []).map((item) => toArticle(item, source)).filter((a): a is Article => a !== null);
}

async function fetchAll(language: NewsLanguage): Promise<NewsResponse> {
  const sources = SOURCES.filter((source) => source.language === language);
  const results = await Promise.allSettled(sources.map(fetchSource));

  const failedSources: string[] = [];
  const byLink = new Map<string, Article>();
  results.forEach((result, i) => {
    const source = sources[i];
    if (result.status === "rejected") {
      console.warn(`Feed failed: ${source.name} (${source.category}) ${source.url}:`, result.reason);
      failedSources.push(`${source.name} (${source.category})`);
      return;
    }
    for (const article of result.value) {
      if (!byLink.has(article.link)) byLink.set(article.link, article);
    }
  });

  const articles = [...byLink.values()].sort(
    (a, b) => (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0),
  );

  return {
    categories: [...new Set(sources.map((s) => s.category))],
    articles,
    fetchedAt: new Date().toISOString(),
    failedSources,
  };
}

export async function getNews(forceRefresh: boolean, language: NewsLanguage): Promise<NewsResponse> {
  const cached = cache.get(language);
  if (!forceRefresh && cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.data;

  let pending = inFlight.get(language);
  if (!pending) {
    pending = fetchAll(language)
      .then((data) => {
        if (data.articles.length > 0) cache.set(language, { data, at: Date.now() });
        return data;
      })
      .finally(() => {
        inFlight.delete(language);
      });
    inFlight.set(language, pending);
  }
  return pending;
}
