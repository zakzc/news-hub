import { test, expect, type Page } from '@playwright/test'
import type { Article, Language, NewsResponse } from '../server/src/types.ts'

function article(id: string, category: string, title: string, language: Language = 'en'): Article {
  return {
    id,
    title,
    link: `https://example.com/${id}`,
    source: 'Example',
    category,
    language,
    publishedAt: new Date().toISOString(),
    summary: `Summary of ${title}`,
    image: null,
  }
}

const EN_CATEGORIES = ['World', 'Tech', 'Sport', 'Entertainment']
const PT_CATEGORIES = ['World', 'Tech', 'Sport', 'Entertainment', 'Brazil']

const EN_ARTICLES = [
  article('w1', 'World', 'World story'),
  article('t1', 'Tech', 'Tech story'),
  article('s1', 'Sport', 'Sport story'),
  article('e1', 'Entertainment', 'Film story'),
]

const PT_ARTICLES = [
  article('pw1', 'World', 'Notícia do mundo', 'pt'),
  article('pb1', 'Brazil', 'Notícia do Brasil', 'pt'),
]

function response(articles: Article[], categories = EN_CATEGORIES): NewsResponse {
  return { categories, articles, fetchedAt: new Date().toISOString(), failedSources: [] }
}

/** Mocks /api/news; `handler` decides the response per request. Returns the request query strings. */
async function mockNews(page: Page, handler: (params: URLSearchParams) => NewsResponse = () => response(EN_ARTICLES)) {
  const requests: string[] = []
  await page.route('**/api/news*', (route) => {
    const url = new URL(route.request().url())
    requests.push(url.search)
    return route.fulfill({ json: handler(url.searchParams) })
  })
  return requests
}

const articles = (page: Page) => page.getByTestId('article')
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const categoryButton = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}\\b`) })

test.describe('category sidebar', () => {
  test('starts on All with every article and per-category counts', async ({ page }) => {
    await mockNews(page)
    await page.goto('/')
    await expect(articles(page)).toHaveCount(4)
    await expect(heading(page)).toHaveText('Top stories')
    await expect(categoryButton(page, 'All')).toHaveAttribute('aria-current', 'page')
    await expect(categoryButton(page, 'All')).toContainText('4')
    for (const name of EN_CATEGORIES) await expect(categoryButton(page, name)).toContainText('1')
  })

  for (const [name, title] of [
    ['World', 'World story'],
    ['Tech', 'Tech story'],
    ['Sport', 'Sport story'],
    ['Entertainment', 'Film story'],
  ]) {
    test(`${name} button shows only ${name} articles and All restores everything`, async ({ page }) => {
      await mockNews(page)
      await page.goto('/')
      await expect(articles(page)).toHaveCount(4)

      await categoryButton(page, name).click()
      await expect(articles(page)).toHaveCount(1)
      await expect(articles(page)).toContainText(title)
      await expect(heading(page)).toHaveText(name)
      await expect(categoryButton(page, name)).toHaveAttribute('aria-current', 'page')
      await expect(categoryButton(page, 'All')).not.toHaveAttribute('aria-current', 'page')

      await categoryButton(page, 'All').click()
      await expect(articles(page)).toHaveCount(4)
      await expect(heading(page)).toHaveText('Top stories')
    })
  }

  test('a category with no articles shows an empty message', async ({ page }) => {
    await mockNews(page, () => response([article('w1', 'World', 'World story')]))
    await page.goto('/')
    await categoryButton(page, 'Entertainment').click()
    await expect(articles(page)).toHaveCount(0)
    await expect(page.getByText('No articles in this category.')).toBeVisible()
  })
})

test.describe('refresh button', () => {
  test('replaces the content with the refreshed news', async ({ page }) => {
    const requests = await mockNews(page, (params) =>
      params.get('refresh') === '1' ? response([article('n1', 'World', 'Fresh story')]) : response(EN_ARTICLES),
    )
    await page.goto('/')
    await expect(articles(page)).toHaveCount(4)

    await page.getByRole('button', { name: 'Refresh' }).click()
    await expect(articles(page)).toHaveCount(1)
    await expect(articles(page)).toContainText('Fresh story')
    await expect(page.getByRole('heading', { name: 'World story' })).toHaveCount(0)
    expect(requests.at(-1)).toContain('refresh=1')
  })

  test('is disabled while refreshing and enabled again afterwards', async ({ page }) => {
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/news*', async (route) => {
      if (new URL(route.request().url()).searchParams.get('refresh') === '1') await gate
      await route.fulfill({ json: response(EN_ARTICLES) })
    })
    await page.goto('/')
    const button = page.getByRole('button', { name: 'Refresh' })
    await expect(button).toBeEnabled()

    await button.click()
    const busy = page.getByRole('button', { name: 'Refreshing…' })
    await expect(busy).toBeDisabled()

    release()
    await expect(button).toBeEnabled()
    await expect(articles(page)).toHaveCount(4)
  })

  test('keeps the selected category after refreshing', async ({ page }) => {
    await mockNews(page, (params) =>
      params.get('refresh') === '1'
        ? response([...EN_ARTICLES, article('t2', 'Tech', 'Second tech story')])
        : response(EN_ARTICLES),
    )
    await page.goto('/')
    await categoryButton(page, 'Tech').click()
    await expect(articles(page)).toHaveCount(1)

    await page.getByRole('button', { name: 'Refresh' }).click()
    await expect(articles(page)).toHaveCount(2)
    await expect(heading(page)).toHaveText('Tech')
    await expect(categoryButton(page, 'Tech')).toHaveAttribute('aria-current', 'page')
  })

  test('keeps the current news and shows an error if refreshing fails', async ({ page }) => {
    await page.route('**/api/news*', (route) =>
      new URL(route.request().url()).searchParams.get('refresh') === '1'
        ? route.fulfill({ status: 502, json: { error: 'down' } })
        : route.fulfill({ json: response(EN_ARTICLES) }),
    )
    await page.goto('/')
    await expect(articles(page)).toHaveCount(4)

    await page.getByRole('button', { name: 'Refresh' }).click()
    await expect(page.getByRole('alert')).toContainText("Couldn't load news")
    await expect(articles(page)).toHaveCount(4)
    await expect(page.getByRole('button', { name: 'Refresh' })).toBeEnabled()
  })
})

test.describe('language buttons', () => {
  const byLanguage = (params: URLSearchParams) =>
    params.get('lang') === 'pt' ? response(PT_ARTICLES, PT_CATEGORIES) : response(EN_ARTICLES)

  test('Pt shows Portuguese news and categories; Eng switches back', async ({ page }) => {
    const requests = await mockNews(page, byLanguage)
    await page.goto('/')
    await expect(articles(page)).toHaveCount(4)
    await expect(page.getByRole('button', { name: 'Eng' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Pt' })).toHaveAttribute('aria-pressed', 'false')

    await page.getByRole('button', { name: 'Pt' }).click()
    await expect(articles(page)).toHaveCount(2)
    await expect(page.getByRole('heading', { name: 'Notícia do Brasil' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'World story' })).toHaveCount(0)
    await expect(categoryButton(page, 'Brazil')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pt' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Eng' })).toHaveAttribute('aria-pressed', 'false')
    expect(requests.at(-1)).toContain('lang=pt')

    await page.getByRole('button', { name: 'Eng' }).click()
    await expect(articles(page)).toHaveCount(4)
    await expect(page.getByRole('heading', { name: 'World story' })).toBeVisible()
    await expect(categoryButton(page, 'Brazil')).toHaveCount(0)
    expect(requests.at(-1)).toContain('lang=en')
  })

  test('switching language resets the category to All', async ({ page }) => {
    await mockNews(page, byLanguage)
    await page.goto('/')
    await categoryButton(page, 'Tech').click()
    await expect(heading(page)).toHaveText('Tech')

    await page.getByRole('button', { name: 'Pt' }).click()
    await expect(heading(page)).toHaveText('Top stories')
    await expect(categoryButton(page, 'All')).toHaveAttribute('aria-current', 'page')
    await expect(articles(page)).toHaveCount(2)
  })

  test('Pt category buttons filter Portuguese news', async ({ page }) => {
    await mockNews(page, byLanguage)
    await page.goto('/')
    await page.getByRole('button', { name: 'Pt' }).click()
    await categoryButton(page, 'Brazil').click()
    await expect(articles(page)).toHaveCount(1)
    await expect(articles(page)).toContainText('Notícia do Brasil')
  })

  test('clicking the active language does not reload', async ({ page }) => {
    const requests = await mockNews(page, byLanguage)
    await page.goto('/')
    await expect(articles(page)).toHaveCount(4)
    const before = requests.length
    await page.getByRole('button', { name: 'Eng' }).click()
    await expect(articles(page)).toHaveCount(4)
    expect(requests.length).toBe(before)
  })

  test('refresh in Pt refreshes Portuguese news', async ({ page }) => {
    const requests = await mockNews(page, byLanguage)
    await page.goto('/')
    await page.getByRole('button', { name: 'Pt' }).click()
    await expect(articles(page)).toHaveCount(2)
    await page.getByRole('button', { name: 'Refresh' }).click()
    await expect.poll(() => requests.at(-1)).toContain('refresh=1')
    expect(requests.at(-1)).toContain('lang=pt')
    await expect(articles(page)).toHaveCount(2)
  })
})

test.describe('theme button', () => {
  const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)

  test('switches the colours both ways and updates its label', async ({ page }) => {
    await mockNews(page)
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('/')
    const html = page.locator('html')
    await expect(html).toHaveAttribute('data-theme', 'light')
    const lightBackground = await background(page)

    await page.getByRole('button', { name: 'Switch to dark mode' }).click()
    await expect(html).toHaveAttribute('data-theme', 'dark')
    await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible()
    expect(await background(page)).not.toBe(lightBackground)

    await page.getByRole('button', { name: 'Switch to light mode' }).click()
    await expect(html).toHaveAttribute('data-theme', 'light')
    expect(await background(page)).toBe(lightBackground)
  })

  test('remembers the choice after reload', async ({ page }) => {
    await mockNews(page)
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('/')
    await page.getByRole('button', { name: 'Switch to dark mode' }).click()
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  })

  test('follows the system theme on first visit', async ({ page }) => {
    await mockNews(page)
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  })
})

test('article cards open the source in a new tab', async ({ page }) => {
  await mockNews(page)
  await page.goto('/')
  const card = articles(page).filter({ hasText: 'Tech story' })
  await expect(card).toHaveAttribute('href', 'https://example.com/t1')
  await expect(card).toHaveAttribute('target', '_blank')
  await expect(card).toHaveAttribute('rel', /noopener/)
})

test.describe('mobile layout', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('fits the screen and every button still works', async ({ page }) => {
    await mockNews(page, (params) =>
      params.get('lang') === 'pt' ? response(PT_ARTICLES, PT_CATEGORIES) : response(EN_ARTICLES),
    )
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('/')
    await expect(articles(page)).toHaveCount(4)

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)

    await categoryButton(page, 'Sport').click()
    await expect(articles(page)).toHaveCount(1)
    await expect(articles(page)).toContainText('Sport story')

    await page.getByRole('button', { name: 'Switch to dark mode' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

    await page.getByRole('button', { name: 'Pt' }).click()
    await expect(articles(page)).toHaveCount(2)

    await page.getByRole('button', { name: 'Refresh' }).click()
    await expect(page.getByRole('button', { name: 'Refresh' })).toBeEnabled()
  })
})

test.describe('API errors', () => {
  test('shows an error when the API fails', async ({ page }) => {
    await page.route('**/api/news*', (route) => route.fulfill({ status: 502, json: { error: 'down' } }))
    await page.goto('/')
    await expect(page.getByRole('alert')).toContainText("Couldn't load news")
  })

  test('rejects a malformed API response', async ({ page }) => {
    await page.route('**/api/news*', (route) => route.fulfill({ json: { articles: 'nope' } }))
    await page.goto('/')
    await expect(page.getByRole('alert')).toContainText('Unexpected response')
  })

  test('lists sources that failed to load', async ({ page }) => {
    await mockNews(page, () => ({ ...response(EN_ARTICLES), failedSources: ['Variety (Entertainment)'] }))
    await page.goto('/')
    await expect(page.getByText('Some sources are unavailable: Variety (Entertainment)')).toBeVisible()
    await expect(articles(page)).toHaveCount(4)
  })
})
