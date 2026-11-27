import { test, expect } from '@playwright/test'
import { EXCLUDED_TOPICS } from '../server/src/sources'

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
