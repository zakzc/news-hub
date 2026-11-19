export interface Article {
  id: string;
  title: string;
  link: string;
  source: string;
  category: string;
  publishedAt: string | null;
  summary: string | null;
  image: string | null;
}

const LANGUAGES = ["en", "pt-BR"] as const;

export type NewsLanguage = (typeof LANGUAGES)[number];

export function isNewsLanguage(value: unknown): value is NewsLanguage {
  return LANGUAGES.some((language) => language === value);
}

export interface NewsResponse {
  categories: string[];
  articles: Article[];
  fetchedAt: string;
  failedSources: string[];
}
