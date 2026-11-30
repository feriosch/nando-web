import { expect, test, type Page } from '@playwright/test'
import { settings } from './draw'

// The Main Tab Screens, Home, Modules and Settings, side by side in one strip (ADR 0019), swiped with
// a finger in a real browser: the strip snaps to a screen, and the address follows it, replaced.

// Home Cards with their data, so Home is long enough to scroll; each answered after a moment, as the
// server would, so a screen gone back to waits for them.
const homeCards: Record<string, unknown> = {
  '/api/calories/home-card': { day: '2026-11-30', consumedCalories: 1240, dailyLimit: 1900, remaining: 660, overLimit: false, steps: 8412, burnedCalories: 410 },
  '/api/calories/weight-card': { latest: { week: '2026-11-23', kg: 71.4 }, bmi: 23.3, change: -0.6 },
  '/api/japanese/home-card': { reviewDay: '2026-11-30', decks: { recognition: { due: 18, newLeft: 6, reviewed: 12 }, production: { due: 9, newLeft: 10, reviewed: 0 } } },
  '/api/money/card': { month: '2026-11', spending: { total: 182400, average3: 196400, essential: 121000, optional: 52000, unmarked: 9400 }, netWorth: { total: 4820000, previous: 4710000 }, unconfirmed: 2 },
  '/api/career/home-card': { looking: false, waiting: 0, top: [] },
  '/api/travel/cards': { cards: [] },
}

async function fakeApi(page: Page) {
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const { pathname } = new URL(route.request().url())
      if (pathname === '/api/settings') return route.fulfill({ json: settings })
      if (pathname in homeCards) {
        await new Promise((resolve) => setTimeout(resolve, 150))
        return route.fulfill({ json: homeCards[pathname] })
      }
      return route.fulfill({ status: 501 })
    },
  )
}

// A finger put down at (x, y), dragged by (dx, dy) over a few frames and lifted, as touch events:
// Chromium scrolls as on a phone.
async function swipe(page: Page, { x, y, dx, dy }: { x: number; y: number; dx: number; dy: number }) {
  const cdp = await page.context().newCDPSession(page)
  const at = (step: number) => [{ x: x + (dx * step) / 12, y: y + (dy * step) / 12, id: 1 }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) })
  for (let step = 1; step <= 12; step++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(step) })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}

const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Tabs' }).getByRole('link', { name })

test('swipes from Home to Modules, replacing the address', async ({ page }) => {
  await fakeApi(page)
  await page.goto('/')
  await expect(title(page, 'Home')).toBeVisible()
  const entries = await page.evaluate(() => history.length)

  await swipe(page, { x: 320, y: 400, dx: -260, dy: 0 })

  await expect(page).toHaveURL('/modules')
  await expect(title(page, 'Modules')).toBeInViewport()
  await expect(tab(page, 'Modules')).toHaveAttribute('aria-current', 'page')
  expect(await page.evaluate(() => history.length)).toBe(entries)
})

test('scrolls Home with a mostly vertical drag, staying on Home', async ({ page }) => {
  await fakeApi(page)
  // A short screen, so Home scrolls.
  await page.setViewportSize({ width: 402, height: 360 })
  await page.goto('/')
  const home = title(page, 'Home')
  await expect(home).toBeVisible()

  await swipe(page, { x: 200, y: 300, dx: -30, dy: -220 })

  await expect(home).not.toBeInViewport()
  await expect(page).toHaveURL('/')
  await expect(tab(page, 'Home')).toHaveAttribute('aria-current', 'page')
})

test('scrolls across to the Main Tab Screen whose tab is tapped, and back', async ({ page }) => {
  await fakeApi(page)
  await page.goto('/')
  await expect(title(page, 'Home')).toBeVisible()

  await tab(page, 'Settings').click()
  await expect(title(page, 'Settings')).toBeInViewport()
  await expect(page).toHaveURL('/settings')

  await tab(page, 'Home').click()
  await expect(title(page, 'Home')).toBeInViewport()
  await expect(page).toHaveURL('/')
})

test('goes back to Home scrolled as it was left, from a Home Card', async ({ page }) => {
  await fakeApi(page)
  // A short screen, so Japanese's Production row sits well down Home.
  await page.setViewportSize({ width: 402, height: 480 })
  await page.goto('/')
  // Every Home Card loaded, so none pushes the row down after it's scrolled to.
  for (const text of ['1,240', '71.4 kg', /182,400/]) await expect(page.getByText(text).first()).toBeAttached()
  const production = page.getByRole('link', { name: /Production/ })
  await production.scrollIntoViewIfNeeded()
  const home = page.getByRole('heading', { level: 1, name: 'Home' }).locator('xpath=ancestor::main/div/div[1]')
  const where = await home.evaluate((screen) => screen.scrollTop)
  expect(where).toBeGreaterThan(200)

  await production.click()
  await page.getByRole('main').getByRole('link', { name: 'Home' }).click()

  await expect(page).toHaveURL('/')
  await expect.poll(() => home.evaluate((screen) => screen.scrollTop)).toBe(where)
  await expect(production).toBeInViewport()
})

test('goes back to Settings as it was left, though it was off view and loads its forms on landing', async ({ page }) => {
  await fakeApi(page)
  await page.setViewportSize({ width: 402, height: 480 })
  await page.goto('/settings')
  const settings = page.getByRole('heading', { level: 1, name: 'Settings' }).locator('xpath=ancestor::main/div/div[3]')
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  const where = await settings.evaluate((screen) => {
    screen.scrollTo(0, screen.scrollHeight)
    return screen.scrollTop
  })
  expect(where).toBeGreaterThan(200)

  // Home, then a Review screen from its Japanese Home Card, and back to Home.
  await tab(page, 'Home').click()
  await page.getByRole('link', { name: /Production/ }).click()
  await page.getByRole('main').getByRole('link', { name: 'Home' }).click()

  await expect(page).toHaveURL('/')
  // Settings' forms load once it's on view again, and then it's where it was.
  await tab(page, 'Settings').click()
  await expect.poll(() => settings.evaluate((screen) => screen.scrollTop)).toBe(where)
})
