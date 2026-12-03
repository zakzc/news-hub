import { test, expect } from '@playwright/test'
import { createNewsService, type FeedItem } from '../server/src/aggregate'
import { EXCLUDED_TOPICS, SOURCES, sourceKey, type Source } from '../server/src/sources'
import type { Article } from '../server/src/types'

test.describe('server API (live feeds)', () => {
  // Offline, the server must answer 502 instead of caching an empty list as success.
  for (const lang of ['en', 'pt'] as const) {
    test(`/api/news?lang=${lang} returns valid articles or 502`, async ({ request }) => {
      const res = await request.get(`/api/news?lang=${lang}`)
      if (res.status() === 502) return
      expect(res.status()).toBe(200)
      const body = await res.json()
      expect(body.articles.length).toBeGreaterThan(0)
      for (const a of body.articles) {
        expect(a.language).toBe(lang)
        expect(a.title).toBeTruthy()
        expect(a.link).toMatch(/^https?:\/\//)
      }
    })
  }

  test('/api/news leaves out excluded sources and ignores unknown values', async ({ request }) => {
    const params = new URLSearchParams([
      ['lang', 'en'],
      ['exclude', 'no/such/source'],
      ['exclude', sourceKey('en', 'World', 'BBC News')],
    ])
    const res = await request.get(`/api/news?${params}`)
    if (res.status() === 502) return
    expect(res.status()).toBe(200)
    const body = await res.json()
    expect(body.articles.length).toBeGreaterThan(0)
    const fromExcluded = body.articles.filter((a: Article) => a.source === 'BBC News' && a.category === 'World')
    expect(fromExcluded).toEqual([])
  })
})

test.describe('sport exclusions', () => {
  const sport = EXCLUDED_TOPICS['Sport'] ?? []
  const excluded = (text: string) => sport.some((p) => p.test(text))

  test('drops rugby and American football', () => {
    for (const title of ['Rugby World Cup final', 'NFL playoffs', 'Super Bowl halftime', 'Futebol americano: resultado']) {
      expect(excluded(title)).toBe(true)
    }
  })

  test('keeps football', () => {
    expect(excluded('Premier League: Arsenal win')).toBe(false)
  })
})

test.describe('source selection (aggregation)', () => {
  const GUARDIAN_FILM = sourceKey('en', 'Entertainment', 'The Guardian')
  const guardianFilmUrls = SOURCES.filter((s) => sourceKey(s.language, s.category, s.name) === GUARDIAN_FILM).map((s) => s.url)
  const allKeys = () => new Set(SOURCES.map((s) => sourceKey(s.language, s.category, s.name)))
  const item = (link: string): FeedItem => ({ title: `Story ${link}`, link })
  const ownItem = (source: Source) => [item(`${source.url}#story`)]

  /** A service over fake feeds that records which URLs were requested. */
  function service(feed: (source: Source) => FeedItem[] = ownItem) {
    const requested: string[] = []
    const { getNews } = createNewsService(async (source) => {
      requested.push(source.url)
      return feed(source)
    })
    return { getNews, requested }
  }

  test('excluding an outlet in a topic skips all its feeds there and no other', async () => {
    expect(guardianFilmUrls).toHaveLength(2)
    const { getNews, requested } = service()
    const news = await getNews('en', false, new Set([GUARDIAN_FILM]))
    expect(requested.sort()).toEqual(SOURCES.map((s) => s.url).filter((url) => !guardianFilmUrls.includes(url)).sort())
    expect(news.articles.some((a) => a.source === 'The Guardian' && a.category === 'Entertainment')).toBe(false)
    expect(news.articles.some((a) => a.source === 'The Guardian' && a.category === 'World')).toBe(true)
    expect(news.categories).toContain('Entertainment')
  })

  test('excluded feeds are not requested on a forced refresh either', async () => {
    const { getNews, requested } = service()
    await getNews('en', true, new Set([GUARDIAN_FILM]))
    expect(requested.filter((url) => guardianFilmUrls.includes(url))).toEqual([])
  })

  test('a story carried by an excluded source appears under the next one', async () => {
    const [first, second] = SOURCES.filter((s) => s.language === 'en')
    const { getNews } = service((source) => (source === first || source === second ? [item('https://example.com/same')] : []))
    expect((await getNews('en', false)).articles).toMatchObject([{ source: first.name }])
    const without = await getNews('en', false, new Set([sourceKey(first.language, first.category, first.name)]))
    expect(without.articles).toMatchObject([{ source: second.name }])
  })

  test('fresh feeds are reused, newly included ones fetched, and Refresh fetches all included', async () => {
    const { getNews, requested } = service()
    const excluded = new Set([GUARDIAN_FILM])
    await getNews('en', false, excluded)
    requested.length = 0

    await getNews('en', false, excluded)
    expect(requested).toEqual([])
    const news = await getNews('en', false)
    expect(requested.sort()).toEqual([...guardianFilmUrls].sort())
    expect(news.articles.some((a) => a.link === `${guardianFilmUrls[0]}#story`)).toBe(true)

    requested.length = 0
    await getNews('en', true, excluded)
    expect(requested).toHaveLength(SOURCES.length - guardianFilmUrls.length)
  })

  test('a failing feed is not reported once excluded', async () => {
    const { getNews } = service((source) => {
      if (guardianFilmUrls.includes(source.url)) throw new Error('down')
      return ownItem(source)
    })
    expect((await getNews('en', false)).failedSources).toContain('The Guardian (Entertainment)')
    expect((await getNews('en', false, new Set([GUARDIAN_FILM]))).failedSources).toEqual([])
  })

  test('rejects when every included feed fails, and retries next time', async () => {
    const { getNews, requested } = service(() => {
      throw new Error('down')
    })
    await expect(getNews('en', false)).rejects.toThrow('All feeds failed')
    requested.length = 0
    await expect(getNews('en', false)).rejects.toThrow('All feeds failed')
    expect(requested).toHaveLength(SOURCES.length)
  })

  test('feeds with no stories, or no included feed, give an empty result', async () => {
    expect((await service(() => []).getNews('en', false)).articles).toEqual([])
    const none = service()
    expect((await none.getNews('en', false, allKeys())).articles).toEqual([])
    expect(none.requested).toEqual([])
  })
})
