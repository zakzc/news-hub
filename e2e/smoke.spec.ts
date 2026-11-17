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

test('shows the brand name and icon', async ({ page }) => {
  await page.goto('/')
  const brand = page.locator('.brand')
  await expect(brand).toHaveText("Zak's News Hub")
  await expect(brand.locator('img')).toHaveJSProperty('naturalWidth', 512)
})
