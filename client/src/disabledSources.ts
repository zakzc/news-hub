import { SOURCES, sourceKey } from '../../server/src/sources.ts'
import type { Article, Language } from './api'

export interface SourceGroup {
  category: string
  sources: { key: string; name: string }[]
}

/** The sources of a language by topic, in sidebar order. An outlet with several feeds in a topic is listed once. */
export function sourceGroups(language: Language): SourceGroup[] {
  const groups = new Map<string, Map<string, string>>()
  for (const { category, name } of SOURCES.filter((s) => s.language === language)) {
    const outlets = groups.get(category) ?? new Map<string, string>()
    outlets.set(sourceKey(language, category, name), name)
    groups.set(category, outlets)
  }
  return Array.from(groups, ([category, outlets]) => ({
    category,
    sources: Array.from(outlets, ([key, name]) => ({ key, name })),
  }))
}

export function isSourceOff({ language, category, source }: Article, disabled: ReadonlySet<string>): boolean {
  return disabled.has(sourceKey(language, category, source))
}

/** Whether every source of the language, or of one of its topics, is off. */
export function allSourcesOff(language: Language, disabled: ReadonlySet<string>, category?: string): boolean {
  const sources = sourceGroups(language)
    .filter((group) => category === undefined || group.category === category)
    .flatMap((group) => group.sources)
  return sources.length > 0 && sources.every(({ key }) => disabled.has(key))
}

/** Drops the sources that are off from the server's "<outlet> (<topic>)" failure labels. */
export function failuresToReport(labels: string[], language: Language, disabled: ReadonlySet<string>): string[] {
  const off = new Set(
    sourceGroups(language).flatMap(({ category, sources }) =>
      sources.filter(({ key }) => disabled.has(key)).map(({ name }) => `${name} (${category})`),
    ),
  )
  return labels.filter((label) => !off.has(label))
}
