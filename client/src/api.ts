import type { NewsResponse } from '../../server/src/types.ts'

export type { Article, NewsResponse } from '../../server/src/types.ts'

function isNewsResponse(value: unknown): value is NewsResponse {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Partial<NewsResponse>
  return Array.isArray(v.articles) && Array.isArray(v.categories) && Array.isArray(v.failedSources)
}

export async function fetchNews(refresh = false): Promise<NewsResponse> {
  const res = await fetch(`/api/news${refresh ? '?refresh=1' : ''}`)
  if (!res.ok) throw new Error(`Server responded ${res.status}`)
  const data: unknown = await res.json()
  if (!isNewsResponse(data)) throw new Error('Unexpected response from server')
  return data
}
