import { test, expect, type Page } from '@playwright/test'
import type { Article, Language, NewsResponse } from '../server/src/types.ts'
import { sourceKey } from '../server/src/sources.ts'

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
  const followButton = (page: Page, title: string) => card(page, title).getByRole('button', { name: /follow this topic/i })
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

  test('refresh keeps Following', async ({ page }) => {
    await mockNews(page, () => response(FOLLOW_ARTICLES))
    await page.goto('/')
    await followButton(page, 'Ukraine attack damages').click()
    await followingButton(page).click()
    await expect(articles(page)).toHaveCount(2)

    await page.getByRole('button', { name: 'Refresh' }).click()
    await expect(page.getByRole('button', { name: 'Refresh' })).toBeEnabled()
    await expect(followingButton(page)).toContainText('2')
    await expect(articles(page)).toHaveCount(2)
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

test.describe('removed', () => {
  const REMOVE_ARTICLES = [
    { ...article('r1', 'World', 'Ukraine attack damages Crimea bridge'), image: 'https://example.com/r1.png' },
    article('r2', 'World', 'Crimea bridge partly collapses after Ukraine drone attack'),
    { ...article('r3', 'Tech', 'Apple launches cheaper iPhone model'), image: 'https://example.com/r3.png' },
    article('r4', 'Sport', 'Arsenal beat Chelsea in London derby'),
  ]
  const card = (page: Page, title: string) => articles(page).filter({ hasText: title })
  const removeButton = (page: Page, title: string) => card(page, title).getByRole('button', { name: 'Remove for today' })

  async function open(page: Page) {
    await mockNews(page, () => response(REMOVE_ARTICLES))
    await page.goto('/')
    await expect(articles(page)).toHaveCount(4)
  }

  test('every card has a minus button beside the follow button', async ({ page }) => {
    await open(page)
    for (const item of await articles(page).all()) {
      const remove = item.getByRole('button', { name: 'Remove for today' })
      const follow = item.getByRole('button', { name: 'Follow this topic' })
      await expect(remove).toBeVisible()
      await expect(follow).toBeVisible()
      const removeBox = (await remove.boundingBox())!
      const followBox = (await follow.boundingBox())!
      expect(removeBox.y).toBe(followBox.y)
      const [left, right] = removeBox.x < followBox.x ? [removeBox, followBox] : [followBox, removeBox]
      expect(left.x + left.width).toBeLessThanOrEqual(right.x)
    }
  })

  test('minus hides only that article from All and its category, and promotes the next image', async ({ page }) => {
    await open(page)
    const featured = page.locator('.card-featured')
    await expect(featured).toContainText('Ukraine attack damages')

    await removeButton(page, 'Ukraine attack damages').click()
    await expect(articles(page)).toHaveCount(3)
    await expect(card(page, 'Ukraine attack damages')).toHaveCount(0)
    await expect(card(page, 'partly collapses')).toBeVisible()
    await expect(featured).toContainText('Apple launches')

    await categoryButton(page, 'World').click()
    await expect(articles(page)).toHaveCount(1)
    await expect(articles(page)).toContainText('partly collapses')
  })

  test('minus hides the article from Following and Monitor, and the counts drop', async ({ page }) => {
    await open(page)
    await card(page, 'Ukraine attack damages').getByRole('button', { name: 'Follow this topic' }).click()
    await categoryButton(page, 'Monitor').click()
    await page.getByRole('searchbox', { name: 'Search the news' }).fill('Ukraine')
    await page.getByRole('button', { name: 'Submit' }).click()
    await expect(articles(page)).toHaveCount(2)

    await removeButton(page, 'partly collapses').click()
    await expect(articles(page)).toHaveCount(1)
    await expect(page.getByRole('status')).toHaveText('1 story matches “Ukraine”')
    await expect(categoryButton(page, 'Monitor')).toContainText('1')
    await expect(categoryButton(page, 'All')).toContainText('3')
    await expect(categoryButton(page, 'World')).toContainText('1')
    await expect(categoryButton(page, 'Following')).toContainText('1')

    await categoryButton(page, 'Following').click()
    await expect(articles(page)).toHaveCount(1)
    await expect(card(page, 'partly collapses')).toHaveCount(0)
  })

  async function followUkraine(page: Page) {
    await card(page, 'Ukraine attack damages').getByRole('button', { name: 'Follow this topic' }).click()
    await expect(categoryButton(page, 'Following')).toContainText('2')
    await categoryButton(page, 'Following').click()
    await expect(articles(page)).toHaveCount(2)
  }

  test('removing a followed story unfollows it, so its related stories leave Following', async ({ page }) => {
    await open(page)
    await followUkraine(page)
    await removeButton(page, 'Ukraine attack damages').click()
    await expect(articles(page)).toHaveCount(0)
    await expect(categoryButton(page, 'Following')).toContainText('0')

    await categoryButton(page, 'All').click()
    await expect(card(page, 'partly collapses')).toBeVisible()
  })

  test('removing a related story keeps the followed one in Following', async ({ page }) => {
    await open(page)
    await followUkraine(page)
    await removeButton(page, 'partly collapses').click()
    await expect(articles(page)).toHaveCount(1)
    await expect(card(page, 'Ukraine attack damages').getByRole('button', { name: 'Unfollow this topic' })).toBeVisible()
    await expect(categoryButton(page, 'Following')).toContainText('1')
  })

  const removedButton = (page: Page) => categoryButton(page, 'Removed')
  const entries = (page: Page) => page.getByRole('main').getByRole('listitem')
  const entry = (page: Page, title: string) => entries(page).filter({ hasText: title })
  const addBack = (page: Page, title: string) => entry(page, title).getByRole('button', { name: 'Add back' })

  test('sidebar has Removed below Monitor, counting the removals', async ({ page }) => {
    await open(page)
    const topics = page.getByRole('navigation', { name: 'Following' })
    await expect(topics.getByRole('button', { name: /^Removed\b/ })).toBeVisible()
    await expect(removedButton(page)).toContainText('0')
    const monitor = (await categoryButton(page, 'Monitor').boundingBox())!
    expect((await removedButton(page).boundingBox())!.y).toBeGreaterThan(monitor.y)

    await removeButton(page, 'Apple launches').click()
    await expect(removedButton(page)).toContainText('1')
    await removeButton(page, 'Arsenal').click()
    await expect(removedButton(page)).toContainText('2')
  })

  test('Removed is a plain list of removed headlines, newest removal first', async ({ page }) => {
    await open(page)
    await removeButton(page, 'Apple launches').click()
    await removeButton(page, 'Arsenal').click()
    await removedButton(page).click()

    await expect(heading(page)).toHaveText('Removed')
    await expect(removedButton(page)).toHaveAttribute('aria-current', 'page')
    await expect(articles(page)).toHaveCount(0)
    await expect(entries(page)).toHaveCount(2)
    await expect(entries(page).nth(0)).toContainText('Arsenal')
    await expect(entries(page).nth(1)).toContainText('Apple launches')

    const link = entry(page, 'Apple launches').getByRole('link')
    await expect(link).toHaveAttribute('href', 'https://example.com/r3')
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', /noopener/)
    await expect(entry(page, 'Apple launches')).toContainText('Example')
    await expect(addBack(page, 'Apple launches')).toBeVisible()
  })

  test('Removed says so when nothing was removed', async ({ page }) => {
    await open(page)
    await removedButton(page).click()
    await expect(page.getByText('Nothing removed today.')).toBeVisible()
    await expect(page.getByText('No articles in this category.')).toHaveCount(0)
    await expect(entries(page)).toHaveCount(0)
  })

  test('Add back restores only that story', async ({ page }) => {
    await open(page)
    await removeButton(page, 'Apple launches').click()
    await removeButton(page, 'Arsenal').click()
    await removedButton(page).click()
    await addBack(page, 'Apple launches').click()

    await expect(entries(page)).toHaveCount(1)
    await expect(entries(page)).toContainText('Arsenal')
    await expect(removedButton(page)).toContainText('1')

    await categoryButton(page, 'All').click()
    await expect(articles(page)).toHaveCount(3)
    await expect(card(page, 'Apple launches')).toBeVisible()
    await expect(card(page, 'Arsenal')).toHaveCount(0)
  })

  test('Add back does not follow the story again', async ({ page }) => {
    await open(page)
    await followUkraine(page)
    await removeButton(page, 'Ukraine attack damages').click()
    await removedButton(page).click()
    await addBack(page, 'Ukraine attack damages').click()
    await expect(page.getByText('Nothing removed today.')).toBeVisible()

    await categoryButton(page, 'All').click()
    const follow = card(page, 'Ukraine attack damages').getByRole('button', { name: 'Follow this topic' })
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    await expect(categoryButton(page, 'Following')).toContainText('0')
  })

  test('the Removed list is kept per language', async ({ page }) => {
    await mockNews(page, (params) =>
      params.get('lang') === 'pt' ? response(PT_ARTICLES, PT_CATEGORIES) : response(REMOVE_ARTICLES),
    )
    await page.goto('/')
    await removeButton(page, 'Apple launches').click()
    await expect(removedButton(page)).toContainText('1')

    await page.getByRole('button', { name: 'Pt' }).click()
    await expect(articles(page)).toHaveCount(2)
    await expect(removedButton(page)).toContainText('0')
    await removedButton(page).click()
    await expect(page.getByText('Nothing removed today.')).toBeVisible()

    await page.getByRole('button', { name: 'Eng' }).click()
    await expect(removedButton(page)).toContainText('1')
    await removedButton(page).click()
    await expect(entries(page)).toContainText('Apple launches')
  })

  test('minus does not open the article', async ({ page, context }) => {
    await open(page)
    let opened = false
    context.on('page', () => (opened = true))
    await removeButton(page, 'Apple launches').click()
    await expect(card(page, 'Apple launches')).toHaveCount(0)
    await page.waitForTimeout(300)
    expect(opened).toBe(false)
  })

  const refreshButton = (page: Page) => page.getByRole('button', { name: 'Refresh' })

  test('removals survive Refresh and a reload', async ({ page }) => {
    await open(page)
    await removeButton(page, 'Apple launches').click()
    await refreshButton(page).click()
    await expect(refreshButton(page)).toBeEnabled()
    await expect(articles(page)).toHaveCount(3)

    await page.reload()
    await expect(articles(page)).toHaveCount(3)
    await expect(card(page, 'Apple launches')).toHaveCount(0)
    await expect(removedButton(page)).toContainText('1')
  })

  // Local times: the day changes at local midnight, not UTC.
  const BEFORE_MIDNIGHT = new Date(2026, 2, 10, 23, 0)
  const AFTER_MIDNIGHT = new Date(2026, 2, 11, 0, 30)

  for (const [name, update] of [
    ['a reload', (page: Page) => page.reload()],
    ['Refresh without a reload', (page: Page) => refreshButton(page).click()],
  ] as const) {
    test(`removals expire the next day, after ${name}`, async ({ page }) => {
      await page.clock.setFixedTime(BEFORE_MIDNIGHT)
      await open(page)
      await removeButton(page, 'Apple launches').click()
      await expect(articles(page)).toHaveCount(3)

      await page.clock.setFixedTime(AFTER_MIDNIGHT)
      await update(page)
      await expect(articles(page)).toHaveCount(4)
      await expect(removedButton(page)).toContainText('0')
      await removedButton(page).click()
      await expect(page.getByText('Nothing removed today.')).toBeVisible()
    })
  }

  test('the Removed list works when loading the news fails', async ({ page }) => {
    await open(page)
    await removeButton(page, 'Apple launches').click()
    await page.route('**/api/news*', (route) => route.fulfill({ status: 502, json: {} }))
    await page.reload()
    await expect(page.getByRole('alert')).toBeVisible()

    await removedButton(page).click()
    await expect(entries(page)).toContainText('Apple launches')
    await addBack(page, 'Apple launches').click()
    await expect(page.getByText('Nothing removed today.')).toBeVisible()
  })

  test('a story that left the news stays listed and can be deleted', async ({ page }) => {
    await mockNews(page, (params) =>
      response(params.get('refresh') === '1' ? REMOVE_ARTICLES.filter((a) => a.id !== 'r3') : REMOVE_ARTICLES),
    )
    await page.goto('/')
    await removeButton(page, 'Apple launches').click()
    await refreshButton(page).click()
    await expect(refreshButton(page)).toBeEnabled()

    await removedButton(page).click()
    await expect(entries(page)).toContainText('Apple launches')
    await addBack(page, 'Apple launches').click()
    await expect(page.getByText('Nothing removed today.')).toBeVisible()
    await expect(removedButton(page)).toContainText('0')
  })

  function storageWarnings(page: Page) {
    const warnings: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'warning' && message.text().includes('removedArticles')) warnings.push(message.text())
    })
    return warnings
  }

  /** Puts a raw value in storage before the app loads. `TODAY` in it becomes the browser's local day. */
  async function seed(page: Page, raw: string) {
    await page.addInitScript((value) => {
      const now = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
      localStorage.setItem('removedArticles', value.replaceAll('TODAY', today))
    }, raw)
  }

  for (const [name, raw] of [
    ['not JSON', '{oops'],
    ['not a list', '{"id":"x"}'],
  ]) {
    test(`stored removals that are ${name} are ignored with a warning`, async ({ page }) => {
      const warnings = storageWarnings(page)
      await seed(page, raw)
      await open(page)
      await expect(removedButton(page)).toContainText('0')
      expect(warnings.length).toBeGreaterThan(0)
    })
  }

  test('invalid stored entries are skipped with a warning and valid ones kept', async ({ page }) => {
    const valid = {
      id: 'r3',
      title: 'Apple launches cheaper iPhone model',
      link: 'https://example.com/r3',
      source: 'Example',
      language: 'en',
      removedOn: 'TODAY',
    }
    const invalid = [
      null,
      'text',
      { ...valid, id: 'a', title: undefined },
      { ...valid, id: 'b', title: 'Script link', link: 'javascript:alert(1)' },
      { ...valid, id: 'c', title: 'Broken link', link: 'not a url' },
      { ...valid, id: 'd', language: 'fr' },
      { ...valid, id: 'e', source: 5 },
      { ...valid, id: 'f', removedOn: 'yesterday' },
    ]
    const warnings = storageWarnings(page)
    await seed(page, JSON.stringify([...invalid, valid]))
    await mockNews(page, () => response(REMOVE_ARTICLES))
    await page.goto('/')
    await expect(articles(page)).toHaveCount(3)
    await expect(removedButton(page)).toContainText('1')
    await removedButton(page).click()
    await expect(entries(page)).toHaveCount(1)
    await expect(entries(page)).toContainText('Apple launches')
    expect(warnings.length).toBeGreaterThan(0)
  })

  test('the app loads with a warning when storage cannot be read', async ({ page }) => {
    const warnings = storageWarnings(page)
    await page.addInitScript(() => {
      const getItem = Storage.prototype.getItem
      Storage.prototype.getItem = function (key) {
        if (key === 'removedArticles') throw new Error('storage blocked')
        return getItem.call(this, key)
      }
    })
    await open(page)
    await expect(removedButton(page)).toContainText('0')
    expect(warnings.length).toBeGreaterThan(0)
  })

  test('remove and Add back still work when saving fails', async ({ page }) => {
    const warnings = storageWarnings(page)
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new Error('quota exceeded')
      }
    })
    await open(page)
    await removeButton(page, 'Apple launches').click()
    await expect(articles(page)).toHaveCount(3)
    await removedButton(page).click()
    await addBack(page, 'Apple launches').click()
    await expect(page.getByText('Nothing removed today.')).toBeVisible()
    await expect(removedButton(page)).toContainText('0')
    expect(warnings).toHaveLength(2)
  })
})

test.describe('sources', () => {
  const sourcesButton = (page: Page) => categoryButton(page, 'Sources')
  const topic = (page: Page, name: string) => page.getByRole('main').getByRole('region', { name, exact: true })
  const toggle = (page: Page, outlet: string, category: string) =>
    page.getByRole('button', { name: `Use ${outlet} in ${category}`, exact: true })

  test('sidebar has Sources below Removed, without a count', async ({ page }) => {
    await mockNews(page)
    await page.goto('/')
    const item = page.getByRole('navigation', { name: 'Following' }).getByRole('button', { name: /^Sources\b/ })
    await expect(item).toHaveText('Sources')
    const removed = (await categoryButton(page, 'Removed').boundingBox())!
    expect((await item.boundingBox())!.y).toBeGreaterThan(removed.y)
  })

  test('lists the sources of the current language grouped by topic', async ({ page }) => {
    await mockNews(page, (params) =>
      params.get('lang') === 'pt' ? response(PT_ARTICLES, PT_CATEGORIES) : response(EN_ARTICLES),
    )
    await page.goto('/')
    await sourcesButton(page).click()
    await expect(heading(page)).toHaveText('Sources')
    await expect(sourcesButton(page)).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(EN_CATEGORIES)
    await expect(articles(page)).toHaveCount(0)
    await expect(page.getByText('No articles in this category.')).toHaveCount(0)
    await expect(topic(page, 'Entertainment').getByRole('listitem').filter({ hasText: 'The Guardian' })).toHaveCount(1)
    await expect(topic(page, 'World').getByRole('listitem').filter({ hasText: 'Al Jazeera' })).toHaveCount(1)

    await page.getByRole('button', { name: 'Pt' }).click()
    await sourcesButton(page).click()
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(PT_CATEGORIES)
    await expect(topic(page, 'Brazil').getByRole('listitem').filter({ hasText: 'CartaCapital' })).toHaveCount(1)
    await expect(page.getByText('Al Jazeera')).toHaveCount(0)
  })

  test('a toggle switches one outlet in one topic between check and X', async ({ page }) => {
    await mockNews(page)
    await page.goto('/')
    await sourcesButton(page).click()
    const world = toggle(page, 'The Guardian', 'World')
    const tech = toggle(page, 'The Guardian', 'Tech')
    await expect(world).toHaveText('✓')
    await expect(world).toHaveAttribute('aria-pressed', 'true')

    await world.click()
    await expect(world).toHaveText('✕')
    await expect(world).toHaveAttribute('aria-pressed', 'false')
    await expect(tech).toHaveAttribute('aria-pressed', 'true')

    await world.click()
    await expect(world).toHaveText('✓')
  })

  const SOURCE_ARTICLES = [
    { ...article('b1', 'World', 'Ukraine attack damages Crimea bridge'), source: 'BBC News', image: 'https://example.com/b1.png' },
    { ...article('g1', 'World', 'Crimea bridge partly collapses after Ukraine drone attack'), source: 'The Guardian' },
    { ...article('g2', 'Tech', 'Apple launches cheaper iPhone model'), source: 'The Guardian', image: 'https://example.com/g2.png' },
    { ...article('s1', 'Sport', 'Arsenal beat Chelsea in London derby'), source: 'BBC Sport' },
  ]
  const BBC_WORLD = sourceKey('en', 'World', 'BBC News')
  const card = (page: Page, title: string) => articles(page).filter({ hasText: title })

  /** Like the server, leaves out the excluded sources. */
  const serve = (items: Article[]) => (params: URLSearchParams) =>
    response(items.filter((a) => !params.getAll('exclude').includes(sourceKey(a.language, a.category, a.source))))

  async function open(page: Page, handler = serve(SOURCE_ARTICLES)) {
    const requests = await mockNews(page, handler)
    await page.goto('/')
    await expect(articles(page)).toHaveCount(4)
    return requests
  }

  async function press(page: Page, outlet: string, category: string) {
    await sourcesButton(page).click()
    await toggle(page, outlet, category).click()
  }

  /** From now on news requests never answer, so only what the app does on its own shows. */
  const holdNews = (page: Page) => page.route('**/api/news*', () => {})

  test('turning a source off hides its cards and updates counts without waiting for the network', async ({ page }) => {
    await open(page)
    await categoryButton(page, 'Monitor').click()
    await page.getByRole('searchbox', { name: 'Search the news' }).fill('Ukraine')
    await page.getByRole('button', { name: 'Submit' }).click()
    await expect(articles(page)).toHaveCount(2)
    await holdNews(page)

    await press(page, 'BBC News', 'World')
    await expect(categoryButton(page, 'All')).toContainText('3')
    await expect(categoryButton(page, 'World')).toContainText('1')
    await expect(categoryButton(page, 'Monitor')).toContainText('1')

    await categoryButton(page, 'Monitor').click()
    await expect(page.getByRole('status')).toHaveText('1 story matches “Ukraine”')
    await categoryButton(page, 'All').click()
    await expect(articles(page)).toHaveCount(3)
    await expect(card(page, 'Ukraine attack damages')).toHaveCount(0)
    await expect(page.locator('.card-featured')).toContainText('Apple launches')
  })

  test('a followed story is hidden while its source is off and stays followed', async ({ page }) => {
    await open(page)
    await card(page, 'Ukraine attack damages').getByRole('button', { name: 'Follow this topic' }).click()
    await expect(categoryButton(page, 'Following')).toContainText('2')

    await press(page, 'BBC News', 'World')
    await expect(categoryButton(page, 'Following')).toContainText('1')
    await categoryButton(page, 'Following').click()
    await expect(articles(page)).toHaveCount(1)
    await expect(articles(page)).toContainText('partly collapses')

    await press(page, 'BBC News', 'World')
    await categoryButton(page, 'Following').click()
    await expect(articles(page)).toHaveCount(2)
    await expect(card(page, 'Ukraine attack damages').getByRole('button', { name: 'Unfollow this topic' })).toBeVisible()
  })

  test('a followed story carried by another source stays in Following under that source', async ({ page }) => {
    await open(page, (params) =>
      response(
        params.getAll('exclude').includes(BBC_WORLD)
          ? [{ ...SOURCE_ARTICLES[0], source: 'Al Jazeera' }, ...SOURCE_ARTICLES.slice(1)]
          : SOURCE_ARTICLES,
      ),
    )
    await card(page, 'Ukraine attack damages').getByRole('button', { name: 'Follow this topic' }).click()
    await press(page, 'BBC News', 'World')
    await categoryButton(page, 'Following').click()
    await expect(card(page, 'Ukraine attack damages')).toContainText('Al Jazeera')
    await expect(articles(page)).toHaveCount(2)
  })

  test('toggles reload the news with the excluded sources, which Refresh and Eng/Pt keep sending', async ({ page }) => {
    const requests = await open(page)

    /** Performs an action that must send one news request, and returns that request's query. */
    async function sentBy(action: () => Promise<unknown>) {
      const before = requests.length
      await action()
      await expect.poll(() => requests.length).toBe(before + 1)
      return new URLSearchParams(requests.at(-1))
    }

    const off = await sentBy(() => press(page, 'BBC News', 'World'))
    expect(off.getAll('exclude')).toEqual([BBC_WORLD])
    expect(off.has('refresh')).toBe(false)

    const refreshed = await sentBy(() => page.getByRole('button', { name: 'Refresh' }).click())
    expect(refreshed.getAll('exclude')).toEqual([BBC_WORLD])

    const portuguese = await sentBy(() => page.getByRole('button', { name: 'Pt' }).click())
    expect(portuguese.getAll('exclude')).toEqual([BBC_WORLD])
    await sentBy(() => page.getByRole('button', { name: 'Eng' }).click())
    await expect(articles(page)).toHaveCount(3)

    const on = await sentBy(() => press(page, 'BBC News', 'World'))
    expect(on.getAll('exclude')).toEqual([])
    await categoryButton(page, 'All').click()
    await expect(card(page, 'Ukraine attack damages')).toBeVisible()
  })

  test('says so when every source of a topic, or of the language, is off', async ({ page }) => {
    await open(page)
    const message = page.getByText('All sources here are turned off. Turn them on in Sources.')
    await sourcesButton(page).click()
    for (const item of await topic(page, 'World').getByRole('button').all()) await item.click()
    await categoryButton(page, 'World').click()
    await expect(categoryButton(page, 'World')).toContainText('0')
    await expect(message).toBeVisible()
    await expect(page.getByText('No articles in this category.')).toHaveCount(0)

    await sourcesButton(page).click()
    const stillOn = page.getByRole('main').getByRole('button', { name: /^Use /, pressed: true })
    while ((await stillOn.count()) > 0) await stillOn.first().click()
    await categoryButton(page, 'All').click()
    await expect(categoryButton(page, 'All')).toContainText('0')
    await expect(message).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('the unavailable notice stops naming a source once it is off', async ({ page }) => {
    await open(page, () => ({ ...response(SOURCE_ARTICLES), failedSources: ['BBC News (World)', 'DW (World)'] }))
    await expect(page.getByText('Some sources are unavailable: BBC News (World), DW (World)')).toBeVisible()
    await holdNews(page)
    await press(page, 'BBC News', 'World')
    await expect(page.getByText('Some sources are unavailable: DW (World)')).toBeVisible()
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
