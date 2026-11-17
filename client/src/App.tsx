import { useEffect, useRef, useState } from 'react'
import { fetchNews, type Article, type Language, type NewsResponse } from './api'
import { ALL, FOLLOWING, countByCategory, filterByCategory } from './news'
import { followingArticles } from './following'
import { Sidebar } from './components/Sidebar'
import { ArticleCard } from './components/ArticleCard'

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
  const latestRequest = useRef(0)
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  )

  const [today] = useState(() =>
    new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }),
  )

  async function load(lang: Language, refresh: boolean) {
    const request = ++latestRequest.current
    setLoading(true)
    setError(null)
    try {
      const data = await fetchNews(lang, refresh)
      if (request === latestRequest.current) setNews(data)
    } catch (err) {
      if (request === latestRequest.current) setError(err instanceof Error ? err.message : 'Failed to load news')
    } finally {
      if (request === latestRequest.current) setLoading(false)
    }
  }

  function refresh() {
    setFollowed([])
    void load(language, true)
  }

  function toggleFollow(article: Article) {
    setFollowed((current) =>
      current.some((a) => a.id === article.id) ? current.filter((a) => a.id !== article.id) : [...current, article],
    )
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
  // Followed stories are kept per language, so switching back restores them.
  const following = followingArticles(
    followed.filter((a) => a.language === language),
    allArticles,
  )
  const followedIds = new Set(followed.map((a) => a.id))
  const articles = category === FOLLOWING ? following : filterByCategory(allArticles, category)
  const featured = articles.find((a) => a.image) ?? null
  const rest = articles.filter((a) => a !== featured)

  return (
    <div className="layout">
      <Sidebar
        categories={news?.categories ?? []}
        counts={countByCategory(allArticles)}
        followingCount={following.length}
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
        {news && news.failedSources.length > 0 && (
          <p className="notice">Some sources are unavailable: {news.failedSources.join(', ')}</p>
        )}
        {!loading && !error && articles.length === 0 && (
          <p className="notice">
            {category === FOLLOWING
              ? 'Nothing followed yet. Click + on a story to follow its topic.'
              : 'No articles in this category.'}
          </p>
        )}

        {featured && (
          <ArticleCard
            article={featured}
            featured
            followed={followedIds.has(featured.id)}
            onToggleFollow={toggleFollow}
          />
        )}
        <div className="grid">
          {rest.map((article) => (
            <ArticleCard
              key={article.id}
              article={article}
              followed={followedIds.has(article.id)}
              onToggleFollow={toggleFollow}
            />
          ))}
        </div>
      </main>
    </div>
  )
}
