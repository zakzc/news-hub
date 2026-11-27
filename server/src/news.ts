import Parser from "rss-parser";
import { createNewsService, type FeedItem, type FetchSource } from "./aggregate.js";

const parser = new Parser<Record<string, unknown>, Pick<FeedItem, "mediaContent" | "mediaThumbnail" | "contentEncoded">>({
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

const fetchSource: FetchSource = async (source) => (await parser.parseURL(source.url)).items ?? [];

export const { getNews } = createNewsService(fetchSource);
