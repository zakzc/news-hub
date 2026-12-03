import type { Article } from './api'

export const ALL = 'All'
export const FOLLOWING = 'Following'
export const MONITOR = 'Monitor'
export const REMOVED = 'Removed'
export const SOURCES_VIEW = 'Sources'

export function emptyMessage(view: string, allSourcesOff: boolean): string {
  if (view === FOLLOWING) return 'Nothing followed yet. Click + on a story to follow its topic.'
  if (view === MONITOR) return 'No news matches this search yet. Refresh later to check again.'
  if (allSourcesOff) return 'All sources here are turned off. Turn them on in Sources.'
  return 'No articles in this category.'
}

export function filterByCategory(articles: Article[], category: string): Article[] {
  return category === ALL ? articles : articles.filter((a) => a.category === category)
}

export function countByCategory(articles: Article[]): Record<string, number> {
  const counts: Record<string, number> = { [ALL]: articles.length }
  for (const a of articles) counts[a.category] = (counts[a.category] ?? 0) + 1
  return counts
}

export function timeAgo(iso: string | null, now = Date.now()): string {
  const time = iso ? Date.parse(iso) : NaN
  if (Number.isNaN(time)) return ''
  const minutes = Math.max(0, Math.round((now - time) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}
