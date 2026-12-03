import { isTauri } from '@tauri-apps/api/core'
import type { Language, NewsResponse } from '../../server/src/types.ts'

export type { Article, Language, NewsResponse } from '../../server/src/types.ts'

function isNewsResponse(value: unknown): value is NewsResponse {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Partial<NewsResponse>
  return Array.isArray(v.articles) && Array.isArray(v.categories) && Array.isArray(v.failedSources)
}

export async function fetchNews(
  language: Language,
  refresh = false,
  excluded: ReadonlySet<string> = new Set(),
): Promise<NewsResponse> {
  if (isTauri()) {
    const { getNews } = await import('./feeds.ts')
    return getNews(language, refresh, excluded)
  }
  const params = new URLSearchParams({ lang: language })
  if (refresh) params.set('refresh', '1')
  for (const key of excluded) params.append('exclude', key)
  const res = await fetch(`/api/news?${params}`)
  if (!res.ok) throw new Error(`Server responded ${res.status}`)
  const data: unknown = await res.json()
  if (!isNewsResponse(data)) throw new Error('Unexpected response from server')
  return data
}
