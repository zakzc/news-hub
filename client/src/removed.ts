import type { Article, Language } from './api'

const STORAGE_KEY = 'removedArticles'

export interface RemovedArticle {
  id: string
  title: string
  link: string
  source: string
  language: Language
  removedOn: string // local calendar day, YYYY-MM-DD
}

export function localDay(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function toRemoved({ id, title, link, source, language }: Article): RemovedArticle {
  return { id, title, link, source, language, removedOn: localDay() }
}

export function todaysRemovals(entries: RemovedArticle[]): RemovedArticle[] {
  const today = localDay()
  return entries.filter((entry) => entry.removedOn === today)
}

function isWebLink(value: unknown): boolean {
  if (typeof value !== 'string') return false
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false // not a URL: the caller rejects the entry and warns
  }
}

function isFilled(value: unknown): boolean {
  return typeof value === 'string' && value !== ''
}

function isRemovedArticle(value: unknown): value is RemovedArticle {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Partial<Record<keyof RemovedArticle, unknown>>
  return (
    isFilled(entry.id) &&
    isFilled(entry.title) &&
    isFilled(entry.source) &&
    isWebLink(entry.link) &&
    (entry.language === 'en' || entry.language === 'pt') &&
    typeof entry.removedOn === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(entry.removedOn)
  )
}

export function loadRemoved(): RemovedArticle[] {
  let value: unknown
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === null) return []
    value = JSON.parse(stored)
  } catch (err) {
    console.warn(`Could not read removed articles from localStorage "${STORAGE_KEY}"; starting with none.`, err)
    return []
  }
  if (!Array.isArray(value)) {
    console.warn(`Ignoring localStorage "${STORAGE_KEY}": the stored removed articles are not a list.`)
    return []
  }
  const entries = value.filter(isRemovedArticle)
  if (entries.length < value.length) {
    console.warn(`Ignoring ${value.length - entries.length} invalid entries in localStorage "${STORAGE_KEY}".`)
  }
  return entries
}

export function saveRemoved(entries: RemovedArticle[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch (err) {
    console.warn(`Could not save removed articles to localStorage "${STORAGE_KEY}"; they last until the app closes.`, err)
  }
}
