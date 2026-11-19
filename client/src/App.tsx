import { useEffect, useState } from 'react'
import { fetchNews, type NewsLanguage, type NewsResponse } from './api'
import { ALL, countByCategory, filterByCategory } from './news'
import { Sidebar } from './components/Sidebar'
import { ArticleCard } from './components/ArticleCard'

type Theme = 'light' | 'dark'

function getInitialLanguage(): NewsLanguage {
  try {
    return localStorage.getItem('news-language') === 'pt-BR' ? 'pt-BR' : 'en'
  } catch {
    return 'en'
  }
}

export default function App() {
  const [news, setNews] = useState<NewsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [category, setCategory] = useState(ALL)
  const [language, setLanguage] = useState<NewsLanguage>(getInitialLanguage)
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  )

  const [today] = useState(() =>
    new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }),
  )

  async function refresh() {
    setLoading(true)
    setError(null)
    try {
      setNews(await fetchNews(language, true))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load news')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let ignore = false
    setNews(null)
    setLoading(true)
    setError(null)
    fetchNews(language)
      .then((data) => !ignore && setNews(data))
      .catch((err: unknown) => !ignore && setError(err instanceof Error ? err.message : 'Failed to load news'))
      .finally(() => !ignore && setLoading(false))
    return () => {
      ignore = true
    }
  }, [language])

  function selectLanguage(next: NewsLanguage) {
    setLanguage(next)
    setCategory(ALL)
    try {
      localStorage.setItem('news-language', next)
    } catch {
      // Language still applies for this session when storage is unavailable.
    }
  }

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

  const articles = filterByCategory(news?.articles ?? [], category)
  const featured = articles.find((a) => a.image) ?? null
  const rest = articles.filter((a) => a !== featured)

  return (
    <div className="layout">
      <Sidebar
        categories={news?.categories ?? []}
        counts={countByCategory(news?.articles ?? [])}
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
            <div className="language-switcher" role="group" aria-label="News source language">
              <button
                className="language-btn"
                aria-pressed={language === 'en'}
                aria-label="English news sources"
                disabled={loading}
                onClick={() => selectLanguage('en')}
              >
                ENG
              </button>
              <button
                className="language-btn"
                aria-pressed={language === 'pt-BR'}
                aria-label="Brazilian Portuguese news sources"
                disabled={loading}
                onClick={() => selectLanguage('pt-BR')}
              >
                PT-BR
              </button>
            </div>
            <button className="btn" onClick={() => void refresh()} disabled={loading}>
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
        {!loading && !error && articles.length === 0 && <p className="notice">No articles in this category.</p>}

        {featured && <ArticleCard article={featured} featured />}
        <div className="grid">
          {rest.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      </main>
    </div>
  )
}
