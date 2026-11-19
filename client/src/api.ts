import type { NewsLanguage, NewsResponse } from '../../server/src/types.ts'

export type { Article, NewsLanguage, NewsResponse } from '../../server/src/types.ts'

function isNewsResponse(value: unknown): value is NewsResponse {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Partial<NewsResponse>
  return Array.isArray(v.articles) && Array.isArray(v.categories) && Array.isArray(v.failedSources)
}

export async function fetchNews(language: NewsLanguage, refresh = false): Promise<NewsResponse> {
  const params = new URLSearchParams({ language })
  if (refresh) params.set('refresh', '1')
  const res = await fetch(`/api/news?${params}`)
  if (!res.ok) throw new Error(`Server responded ${res.status}`)
  const data: unknown = await res.json()
  if (!isNewsResponse(data)) throw new Error('Unexpected response from server')
  return data
}
