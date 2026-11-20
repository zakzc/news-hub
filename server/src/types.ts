export type Language = "en" | "pt";

export interface Article {
  id: string;
  title: string;
  link: string;
  source: string;
  category: string;
  language: Language;
  publishedAt: string | null;
  summary: string | null;
  image: string | null;
}

export interface NewsResponse {
  categories: string[];
  articles: Article[];
  fetchedAt: string;
  failedSources: string[];
}
