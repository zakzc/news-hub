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

test.describe('following', () => {
  const FOLLOW_ARTICLES = [
    article('f1', 'World', 'Ukraine attack damages Crimea bridge'),
    article('f2', 'World', 'Crimea bridge partly collapses after Ukraine drone attack'),
    article('f3', 'Tech', 'Apple launches cheaper iPhone model'),
    article('f4', 'Sport', 'Arsenal beat Chelsea in London derby'),
  ]
  const card = (page: Page, title: string) => articles(page).filter({ hasText: title })
  const followButton = (page: Page, title: string) => card(page, title).getByRole('button')
  const followingButton = (page: Page) => categoryButton(page, 'Following')

  test('sidebar has a Following entry below the categories, empty at first', async ({ page }) => {
    await mockNews(page, () => response(FOLLOW_ARTICLES))
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Following' })
    await expect(nav).toBeVisible()
    await expect(followingButton(page)).toContainText('0')

    const categoriesBox = await page.getByRole('navigation', { name: 'Categories' }).boundingBox()
    const followingBox = await nav.boundingBox()
    expect(followingBox!.y).toBeGreaterThan(categoriesBox!.y + categoriesBox!.height)

    await followingButton(page).click()
    await expect(heading(page)).toHaveText('Following')
    await expect(articles(page)).toHaveCount(0)
    await expect(page.getByText('Nothing followed yet')).toBeVisible()
  })

  test('every card has a follow button that toggles', async ({ page }) => {
    await mockNews(page, () => response(FOLLOW_ARTICLES))
    await page.goto('/')
    await expect(articles(page).getByRole('button', { name: 'Follow this topic' })).toHaveCount(4)

    const button = followButton(page, 'Apple launches')
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(button).toHaveAccessibleName('Unfollow this topic')
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'false')
  })

  test('following a story groups it with related stories only', async ({ page }) => {
    await mockNews(page, () => response(FOLLOW_ARTICLES))
    await page.goto('/')
    await followButton(page, 'Ukraine attack damages').click()
    await expect(followingButton(page)).toContainText('2')

    await followingButton(page).click()
    await expect(articles(page)).toHaveCount(2)
    await expect(card(page, 'Ukraine attack damages')).toBeVisible()
    await expect(card(page, 'partly collapses')).toBeVisible()
    await expect(card(page, 'Apple launches')).toHaveCount(0)
    await expect(card(page, 'Arsenal')).toHaveCount(0)
  })

  test('following stories on different topics groups both', async ({ page }) => {
    await mockNews(page, () => response(FOLLOW_ARTICLES))
    await page.goto('/')
    await followButton(page, 'Ukraine attack damages').click()
    await followButton(page, 'Arsenal').click()
    await followingButton(page).click()
    await expect(articles(page)).toHaveCount(3)
    await expect(card(page, 'Apple launches')).toHaveCount(0)
  })

  test('unfollowing removes the story and its related stories', async ({ page }) => {
    await mockNews(page, () => response(FOLLOW_ARTICLES))
    await page.goto('/')
    await followButton(page, 'Ukraine attack damages').click()
    await followingButton(page).click()
    await expect(articles(page)).toHaveCount(2)

    await followButton(page, 'Ukraine attack damages').click()
    await expect(articles(page)).toHaveCount(0)
    await expect(followingButton(page)).toContainText('0')
  })

  test('refresh clears Following', async ({ page }) => {
    await mockNews(page, () => response(FOLLOW_ARTICLES))
    await page.goto('/')
    await followButton(page, 'Ukraine attack damages').click()
    await followingButton(page).click()
    await expect(articles(page)).toHaveCount(2)

    await page.getByRole('button', { name: 'Refresh' }).click()
    await expect(page.getByRole('button', { name: 'Refresh' })).toBeEnabled()
    await expect(followingButton(page)).toContainText('0')
    await expect(articles(page)).toHaveCount(0)
    await expect(page.getByText('Nothing followed yet')).toBeVisible()
  })

  test('followed stories are kept per language', async ({ page }) => {
    await mockNews(page, (params) =>
      params.get('lang') === 'pt' ? response(PT_ARTICLES, PT_CATEGORIES) : response(FOLLOW_ARTICLES),
    )
    await page.goto('/')
    await followButton(page, 'Ukraine attack damages').click()
    await expect(followingButton(page)).toContainText('2')

    await page.getByRole('button', { name: 'Pt' }).click()
    await expect(articles(page)).toHaveCount(2)
    await expect(followingButton(page)).toContainText('0')

    await page.getByRole('button', { name: 'Eng' }).click()
    await expect(articles(page)).toHaveCount(4)
    await expect(followingButton(page)).toContainText('2')
  })

  test('clicking the follow button does not open the article', async ({ page, context }) => {
    await mockNews(page, () => response(FOLLOW_ARTICLES))
    await page.goto('/')
    let opened = false
    context.on('page', () => (opened = true))
    await followButton(page, 'Apple launches').click()
    await page.waitForTimeout(300)
    expect(opened).toBe(false)
  })
})

test.describe('monitor', () => {
  const MONITOR_ARTICLES = [
    { ...article('m1', 'World', 'Ukraine strikes Crimea bridge'), summary: 'Drone attack on the Kerch crossing' },
    { ...article('m2', 'Tech', 'Nvidia shares fall after CEO news'), summary: 'Chipmaker stock drops' },
    { ...article('m3', 'Sport', 'Brasília hosts the national final'), summary: 'Football in the capital' },
    { ...article('m4', 'World', 'Talks on Ukraine ceasefire resume'), summary: 'Diplomats meet in Geneva' },
  ]
  const monitorButton = (page: Page) => categoryButton(page, 'Monitor')
  const searchInput = (page: Page) => page.getByRole('searchbox', { name: 'Search the news' })
  const submit = (page: Page) => page.getByRole('button', { name: 'Submit' })

  async function openMonitor(page: Page, articles = MONITOR_ARTICLES) {
    const requests = await mockNews(page, (params) =>
      params.get('lang') === 'pt' ? response(PT_ARTICLES, PT_CATEGORIES) : response(articles),
    )
    await page.goto('/')
    await expect(page.getByTestId('article')).toHaveCount(articles.length)
    await monitorButton(page).click()
    return requests
  }

  test('sidebar has Monitor below Following', async ({ page }) => {
    await mockNews(page, () => response(MONITOR_ARTICLES))
    await page.goto('/')
    const following = await categoryButton(page, 'Following').boundingBox()
    const monitor = await monitorButton(page).boundingBox()
    expect(monitor!.y).toBeGreaterThan(following!.y)
  })

  test('clicking Monitor shows a search field and submit button and no articles yet', async ({ page }) => {
    await openMonitor(page)
    await expect(heading(page)).toHaveText('Monitor')
    await expect(monitorButton(page)).toHaveAttribute('aria-current', 'page')
    await expect(searchInput(page)).toBeVisible()
    await expect(submit(page)).toBeVisible()
    await expect(articles(page)).toHaveCount(0)
    await expect(page.getByText('Enter at least 4 characters.')).toBeVisible()
  })

  test('the search field is only on the Monitor page', async ({ page }) => {
    await openMonitor(page)
    await categoryButton(page, 'All').click()
    await expect(searchInput(page)).toHaveCount(0)
  })

  for (const short of ['', 'a', 'ab', 'abc', '   abc   ', '      ']) {
    test(`rejects a search of ${JSON.stringify(short)} (3 characters or fewer)`, async ({ page }) => {
      await openMonitor(page)
      await searchInput(page).fill(short)
      await expect(submit(page)).toBeDisabled()
      await searchInput(page).press('Enter')
      await expect(page.getByRole('status')).toHaveCount(0)
      await expect(articles(page)).toHaveCount(0)
    })
  }

  test('enables submit at 4 characters', async ({ page }) => {
    await openMonitor(page)
    await searchInput(page).fill('abc')
    await expect(submit(page)).toBeDisabled()
    await searchInput(page).press('End')
    await searchInput(page).pressSequentially('d')
    await expect(submit(page)).toBeEnabled()
  })

  test('submit shows every story matching the text', async ({ page }) => {
    await openMonitor(page)
    await searchInput(page).fill('Ukraine')
    await submit(page).click()
    await expect(articles(page)).toHaveCount(2)
    await expect(articles(page).filter({ hasText: 'Crimea bridge' })).toBeVisible()
    await expect(articles(page).filter({ hasText: 'ceasefire' })).toBeVisible()
    await expect(page.getByRole('status')).toHaveText('2 stories match “Ukraine”')
    await expect(monitorButton(page)).toContainText('2')
  })

  test('pressing Enter submits too', async ({ page }) => {
    await openMonitor(page)
    await searchInput(page).fill('Nvidia')
    await searchInput(page).press('Enter')
    await expect(articles(page)).toHaveCount(1)
    await expect(page.getByRole('status')).toHaveText('1 story matches “Nvidia”')
  })

  test('matches summaries, ignores case and accents', async ({ page }) => {
    await openMonitor(page)
    await searchInput(page).fill('KERCH')
    await submit(page).click()
    await expect(articles(page)).toHaveCount(1)
    await expect(articles(page)).toContainText('Crimea bridge')

    await searchInput(page).fill('brasilia')
    await submit(page).click()
    await expect(articles(page)).toHaveCount(1)
    await expect(articles(page)).toContainText('Brasília')
  })

  test('requires every word of a multi-word search', async ({ page }) => {
    await openMonitor(page)
    await searchInput(page).fill('Ukraine ceasefire')
    await submit(page).click()
    await expect(articles(page)).toHaveCount(1)
    await expect(articles(page)).toContainText('ceasefire')
  })

  test('matches whole words from their start, not text inside other words', async ({ page }) => {
    await openMonitor(page)
    await searchInput(page).fill('raine')
    await submit(page).click()
    await expect(articles(page)).toHaveCount(0)
    await expect(page.getByText('No news matches this search yet')).toBeVisible()
  })

  test('a new search replaces the previous results', async ({ page }) => {
    await openMonitor(page)
    await searchInput(page).fill('Ukraine')
    await submit(page).click()
    await expect(articles(page)).toHaveCount(2)
    await searchInput(page).fill('Nvidia')
    await submit(page).click()
    await expect(articles(page)).toHaveCount(1)
    await expect(articles(page)).toContainText('Nvidia')
  })

  test('keeps the search when leaving and coming back', async ({ page }) => {
    await openMonitor(page)
    await searchInput(page).fill('Ukraine')
    await submit(page).click()
    await categoryButton(page, 'Tech').click()
    await monitorButton(page).click()
    await expect(searchInput(page)).toHaveValue('Ukraine')
    await expect(articles(page)).toHaveCount(2)
  })

  test('refresh re-runs the search on the fresh news', async ({ page }) => {
    await mockNews(page, (params) =>
      params.get('refresh') === '1'
        ? response([...MONITOR_ARTICLES, article('m5', 'World', 'Ukraine wins Eurovision bid')])
        : response(MONITOR_ARTICLES),
    )
    await page.goto('/')
    await monitorButton(page).click()
    await searchInput(page).fill('Ukraine')
    await submit(page).click()
    await expect(articles(page)).toHaveCount(2)

    await page.getByRole('button', { name: 'Refresh' }).click()
    await expect(articles(page)).toHaveCount(3)
    await expect(page.getByRole('status')).toHaveText('3 stories match “Ukraine”')
  })
})

test('article cards open the source in a new tab', async ({ page }) => {
  await mockNews(page)
  await page.goto('/')
  const link = articles(page).filter({ hasText: 'Tech story' }).getByRole('link')
  await expect(link).toHaveAttribute('href', 'https://example.com/t1')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', /noopener/)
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

    await articles(page).first().getByRole('button', { name: 'Follow this topic' }).click()
    await categoryButton(page, 'Following').click()
    await expect(heading(page)).toHaveText('Following')
    await expect(articles(page)).not.toHaveCount(0)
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
