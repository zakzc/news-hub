import { test, expect } from '@playwright/test'

test('API health check responds through the Vite proxy', async ({ request }) => {
  const res = await request.get('/api/health')
  expect(res.ok()).toBe(true)
  expect(await res.json()).toEqual({ ok: true })
})

test('client app renders', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#root')).not.toBeEmpty()
})

test('language switcher requests the selected language', async ({ page }) => {
  const languages: (string | null)[] = []
  await page.route('**/api/news?*', async (route) => {
    languages.push(new URL(route.request().url()).searchParams.get('language'))
    await route.fulfill({ json: { categories: [], articles: [], fetchedAt: new Date().toISOString(), failedSources: [] } })
  })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'English news sources' })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Brazilian Portuguese news sources' }).click()
  await expect(page.getByRole('button', { name: 'Brazilian Portuguese news sources' })).toHaveAttribute('aria-pressed', 'true')
  expect(languages).toContain('pt-BR')
})

test('API rejects an unsupported language', async ({ request }) => {
  const res = await request.get('/api/news?language=xx')
  expect(res.status()).toBe(400)
})
