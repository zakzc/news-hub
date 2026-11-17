import { test, expect, type Page } from '@playwright/test'
import type { Article, NewsResponse } from '../server/src/types.ts'

function article(id: string, category: string, title: string): Article {
  return {
    id,
    title,
    link: `https://example.com/${id}`,
    source: 'Example',
    category,
    publishedAt: new Date().toISOString(),
    summary: `Summary of ${title}`,
    image: null,
  }
}

function response(articles: Article[]): NewsResponse {
  return { categories: ['World', 'Tech', 'Sport'], articles, fetchedAt: new Date().toISOString(), failedSources: [] }
}

async function mockNews(page: Page, articles: Article[]) {
  const requests: string[] = []
  await page.route('**/api/news*', (route) => {
    requests.push(route.request().url())
    return route.fulfill({ json: response(articles) })
  })
  return requests
}

const ARTICLES = [
  article('w1', 'World', 'World story'),
  article('t1', 'Tech', 'Tech story'),
  article('s1', 'Sport', 'Sport story'),
]

test('shows articles from all categories by default', async ({ page }) => {
  await mockNews(page, ARTICLES)
  await page.goto('/')
  await expect(page.getByTestId('article')).toHaveCount(3)
})

test('category filter shows only that category', async ({ page }) => {
  await mockNews(page, ARTICLES)
  await page.goto('/')
  await page.getByRole('button', { name: /^Tech/ }).click()
  await expect(page.getByTestId('article')).toHaveCount(1)
  await expect(page.getByTestId('article')).toContainText('Tech story')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tech')
})

test('refresh button refetches with refresh flag', async ({ page }) => {
  const requests = await mockNews(page, ARTICLES)
  await page.goto('/')
  await expect(page.getByTestId('article')).toHaveCount(3)
  await page.getByRole('button', { name: 'Refresh' }).click()
  await expect.poll(() => requests.some((url) => url.includes('refresh=1'))).toBe(true)
})

test('theme toggle switches and persists', async ({ page }) => {
  await mockNews(page, ARTICLES)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', 'light')
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(html).toHaveAttribute('data-theme', 'dark')
})

test('shows an error when the API fails', async ({ page }) => {
  await page.route('**/api/news*', (route) => route.fulfill({ status: 502, json: { error: 'down' } }))
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText("Couldn't load news")
})

test('ignores a malformed API response', async ({ page }) => {
  await page.route('**/api/news*', (route) => route.fulfill({ json: { articles: 'nope' } }))
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Unexpected response')
})
