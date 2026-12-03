import { useEffect, useRef, useState } from 'react'
import { fetchNews, type Article, type Language, type NewsResponse } from './api'
import { ALL, FOLLOWING, MONITOR, REMOVED, SOURCES_VIEW, countByCategory, emptyMessage, filterByCategory } from './news'
import { followingArticles } from './following'
import { searchArticles } from './search'
import { allSourcesOff, failuresToReport, isSourceOff, sourceGroups } from './disabledSources'
import { loadRemoved, saveRemoved, toRemoved, todaysRemovals, type RemovedArticle } from './removed'
import { Sidebar } from './components/Sidebar'
import { ArticleCard } from './components/ArticleCard'
import { MonitorSearch } from './components/MonitorSearch'
import { RemovedList } from './components/RemovedList'
import { SourceList } from './components/SourceList'

type Theme = 'light' | 'dark'

const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'en', label: 'Eng' },
  { value: 'pt', label: 'Pt' },
]

export default function App() {
  const [news, setNews] = useState<NewsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [category, setCategory] = useState(ALL)
  const [language, setLanguage] = useState<Language>('en')
  const [followed, setFollowed] = useState<Article[]>([])
  const [removed, setRemoved] = useState(loadRemoved)
  const [disabled, setDisabled] = useState<ReadonlySet<string>>(() => new Set())
  const [monitorQuery, setMonitorQuery] = useState<string | null>(null)
  const latestRequest = useRef(0)
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  )

  const [today] = useState(() =>
    new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }),
  )

  async function load(lang: Language, refresh: boolean, excluded = disabled) {
    const request = ++latestRequest.current
    setLoading(true)
    setError(null)
    try {
      const data = await fetchNews(lang, refresh, excluded)
      if (request === latestRequest.current) setNews(data)
    } catch (err) {
      if (request === latestRequest.current) setError(err instanceof Error ? err.message : 'Failed to load news')
    } finally {
      if (request === latestRequest.current) setLoading(false)
    }
  }

  function refresh() {
    void load(language, true)
  }

  function toggleFollow(article: Article) {
    setFollowed((current) =>
      current.some((a) => a.id === article.id) ? current.filter((a) => a.id !== article.id) : [...current, article],
    )
  }

  // Saving only today's entries prunes the expired ones.
  function updateRemoved(entries: RemovedArticle[]) {
    const current = todaysRemovals(entries)
    setRemoved(current)
    saveRemoved(current)
  }

  function removeArticle(article: Article) {
    updateRemoved([...removed, toRemoved(article)])
    setFollowed((current) => current.filter((a) => a.id !== article.id))
  }

  function restoreArticle(id: string) {
    updateRemoved(removed.filter((r) => r.id !== id))
  }

  function toggleSource(key: string) {
    const next = new Set(disabled)
    if (!next.delete(key)) next.add(key)
    setDisabled(next)
    // `next` is passed on because the state isn't updated yet.
    void load(language, false, next)
  }

  function selectLanguage(lang: Language) {
    if (lang === language) return
    setLanguage(lang)
    setCategory(ALL)
    setNews(null)
    void load(lang, false)
  }

  useEffect(() => {
    let ignore = false
    // A later load (language switch or refresh) supersedes this initial one.
    const isStale = () => ignore || latestRequest.current !== 0
    fetchNews('en')
      .then((data) => !isStale() && setNews(data))
      .catch((err: unknown) => !isStale() && setError(err instanceof Error ? err.message : 'Failed to load news'))
      .finally(() => !isStale() && setLoading(false))
    return () => {
      ignore = true
    }
  }, [])

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('theme', next)
    } catch {
      // Storage unavailable (e.g. private mode); theme still applies for this session.
    }
  }

  const allArticles = news?.articles ?? []
  // Derived on each render, so removals expire at the first update after midnight.
  const removedToday = todaysRemovals(removed)
  const removedIds = new Set(removedToday.map((r) => r.id))
  const isVisible = (article: Article) => !removedIds.has(article.id) && !isSourceOff(article, disabled)
  const removedInLanguage = removedToday.filter((r) => r.language === language).reverse()
  const visibleArticles = allArticles.filter(isVisible)
  // Followed stories are kept per language, so switching back restores them.
  // Removed stories are filtered from the result so they don't shift the similarity scores of the rest.
  const following = followingArticles(
    followed
      .filter((a) => a.language === language)
      // A followed story whose source is off may now come from another source.
      .map((a) => (isSourceOff(a, disabled) ? (allArticles.find((loaded) => loaded.id === a.id) ?? a) : a)),
    allArticles,
  ).filter(isVisible)
  const followedIds = new Set(followed.map((a) => a.id))
  const monitorResults = monitorQuery ? searchArticles(monitorQuery, visibleArticles) : []
  const articles =
    category === FOLLOWING
      ? following
      : category === MONITOR
        ? monitorResults
        : filterByCategory(visibleArticles, category)
  const featured = articles.find((a) => a.image) ?? null
  const rest = articles.filter((a) => a !== featured)
  const failedSources = failuresToReport(news?.failedSources ?? [], language, disabled)

  return (
    <div className="layout">
      <Sidebar
        categories={news?.categories ?? []}
        counts={countByCategory(visibleArticles)}
        followingCount={following.length}
        monitorCount={monitorQuery ? monitorResults.length : null}
        removedCount={removedInLanguage.length}
        selected={category}
        onSelect={setCategory}
      />
      <main className="main">
        <header className="topbar">
          <div>
            <h1>{category === ALL ? 'Top stories' : category}</h1>
            <p className="subtitle">{today}</p>
          </div>
          <div className="actions">
            <div className="segmented" role="group" aria-label="News language">
              {LANGUAGES.map(({ value, label }) => (
                <button key={value} aria-pressed={value === language} onClick={() => selectLanguage(value)}>
                  {label}
                </button>
              ))}
            </div>
            <button className="btn" onClick={refresh} disabled={loading}>
              {loading ? 'Refreshing…' : 'Refresh'}
            </button>
            <button
              className="btn btn-icon"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? '☀' : '☾'}
            </button>
          </div>
        </header>

        {error && <p className="notice notice-error" role="alert">Couldn't load news: {error}</p>}
        {failedSources.length > 0 && <p className="notice">Some sources are unavailable: {failedSources.join(', ')}</p>}
        {category === MONITOR && (
          <>
            <MonitorSearch initialQuery={monitorQuery ?? ''} onSubmit={setMonitorQuery} />
            {monitorQuery && news && (
              <p className="subtitle monitor-summary" role="status">
                {monitorResults.length} {monitorResults.length === 1 ? 'story matches' : 'stories match'} “
                {monitorQuery}”
              </p>
            )}
          </>
        )}

        {category === REMOVED && <RemovedList entries={removedInLanguage} onRestore={restoreArticle} />}

        {category === SOURCES_VIEW && (
          <SourceList groups={sourceGroups(language)} disabled={disabled} onToggle={toggleSource} />
        )}

        {!loading && !error && articles.length === 0 && category !== REMOVED && category !== SOURCES_VIEW && (category !== MONITOR || monitorQuery) && (
          <p className="notice">
            {emptyMessage(category, allSourcesOff(language, disabled, category === ALL ? undefined : category))}
          </p>
        )}

        {featured && (
          <ArticleCard
            article={featured}
            featured
            followed={followedIds.has(featured.id)}
            onToggleFollow={toggleFollow}
            onRemove={removeArticle}
          />
        )}
        <div className="grid">
          {rest.map((article) => (
            <ArticleCard
              key={article.id}
              article={article}
              followed={followedIds.has(article.id)}
              onToggleFollow={toggleFollow}
              onRemove={removeArticle}
            />
          ))}
        </div>
      </main>
    </div>
  )
}
