import type { Article } from './api'
import { normalize } from './following'

export const MIN_QUERY_LENGTH = 4

export function isValidQuery(query: string): boolean {
  return query.trim().length >= MIN_QUERY_LENGTH
}

/** Articles whose headline or summary contains every word of the query (accent- and case-insensitive, word-prefix match). */
export function searchArticles(query: string, articles: Article[]): Article[] {
  const words = normalize(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  if (words.length === 0) return []
  // Words contain only letters and digits, so they are safe to embed in a pattern.
  const patterns = words.map((word) => new RegExp(`(^|[^\\p{L}\\p{N}])${word}`, 'u'))
  return articles.filter((article) => {
    const text = normalize(`${article.title} ${article.summary ?? ''}`)
    return patterns.every((pattern) => pattern.test(text))
  })
}
