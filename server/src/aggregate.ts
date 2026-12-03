import { EXCLUDED_TOPICS, SOURCES, sourceKey, type Source } from "./sources.js";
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
interface Feed {
  // Last successful result, so one failing feed keeps its previous stories.
  articles: Article[];
  attemptedAt: number | null;
  failed: boolean;
  inFlight: Promise<void> | null;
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
  const feeds = new Map<string, Feed>();

  function feedOf(source: Source): Feed {
    let feed = feeds.get(source.url);
    if (!feed) {
      feed = { articles: [], attemptedAt: null, failed: false, inFlight: null };
      feeds.set(source.url, feed);
    }
    return feed;
  }

  async function fetchArticles(source: Source): Promise<Article[]> {
    const items = await fetchSource(source);
    return items.map((item) => toArticle(item, source)).filter((a): a is Article => a !== null);
  }

  async function fetchFeed(source: Source, feed: Feed): Promise<void> {
    try {
      feed.articles = await fetchArticles(source);
      feed.failed = false;
    } catch (reason) {
      console.warn(`Feed failed: ${source.name} (${source.category}) ${source.url}:`, reason);
      feed.failed = true;
    } finally {
      feed.attemptedAt = Date.now();
    }
  }

  /** Fetches the feed if needed; concurrent requests share the fetch already in flight. */
  async function update(source: Source, forceRefresh: boolean): Promise<void> {
    const feed = feedOf(source);
    const fresh = feed.attemptedAt !== null && Date.now() - feed.attemptedAt < CACHE_TTL_MS;
    if (fresh && !forceRefresh) return;
    feed.inFlight ??= fetchFeed(source, feed).finally(() => {
      feed.inFlight = null;
    });
    return feed.inFlight;
  }

  async function getNews(
    language: Language,
    forceRefresh: boolean,
    excluded: ReadonlySet<string> = new Set(),
  ): Promise<NewsResponse> {
    const included = SOURCES.filter((s) => !excluded.has(sourceKey(s.language, s.category, s.name)));
    await Promise.all(included.map((source) => update(source, forceRefresh)));

    const failed = included.filter((source) => feedOf(source).failed);
    const byLink = new Map<string, Article>();
    for (const source of included) {
      for (const article of feedOf(source).articles) {
        if (!byLink.has(article.link)) byLink.set(article.link, article);
      }
    }

    if (byLink.size === 0 && failed.length > 0) {
      // Leave the failed feeds stale, so the next request retries them.
      for (const source of failed) feedOf(source).attemptedAt = null;
      throw new Error("All feeds failed");
    }

    const articles = [...byLink.values()].sort(
      (a, b) => (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0),
    );
    const attempts = included.flatMap((source) => feedOf(source).attemptedAt ?? []);

    return {
      categories: [...new Set(SOURCES.filter((s) => s.language === language).map((s) => s.category))],
      articles: articles.filter((a) => a.language === language),
      fetchedAt: new Date(attempts.length > 0 ? Math.min(...attempts) : Date.now()).toISOString(),
      failedSources: failed.filter((s) => s.language === language).map((s) => `${s.name} (${s.category})`),
    };
  }

  return { getNews };
}
