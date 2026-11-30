import { expect, test, type Page } from '@playwright/test'
import type { DayView, Entry } from '../src/modules/calories/calories'
import { settings } from './draw'
import { swipe } from './touch'

// The Calories Day view's Days of the Editable Window, side by side in one strip (ADR 0020), swiped
// with a finger in a real browser. Today is Monday 9 November in Tokyo.

// A Day with enough Entries to scroll, each named after its Day, such as "Onigiri 3 on 2026-11-08".
function longDay(day: string): DayView {
  const entries: Entry[] = Array.from({ length: 16 }, (_, i) => ({
    id: `e${i}`,
    day,
    mealId: null,
    name: `Onigiri ${i + 1} on ${day}`,
    kcalPerServing: 100,
    servings: 1,
    kcal: 100,
    loggedAt: `${day}T03:00:00Z`,
  }))
  return {
    day,
    consumedCalories: 1600,
    dailyLimit: 2000,
    remaining: 400,
    overLimit: false,
    steps: null,
    burnedCalories: null,
    entries,
    activity: { healthSync: null, walks: [] },
  }
}

async function open(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-08T20:00:00Z'))
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => {
      const { pathname } = new URL(route.request().url())
      if (pathname === '/api/settings') return route.fulfill({ json: settings })
      const day = /^\/api\/calories\/days\/(\d{4}-\d{2}-\d{2})$/.exec(pathname)?.[1]
      if (day) return route.fulfill({ json: longDay(day) })
      if (pathname === '/api/calories/meals') return route.fulfill({ json: [] })
      return route.fulfill({ status: 501 })
    },
  )
  await page.goto('/calories')
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
  await expect(page.getByText('Onigiri 1 on 2026-11-09')).toBeVisible()
}

test('swipes back from today to yesterday, replacing the address', async ({ page }) => {
  await open(page)
  const entries = await page.evaluate(() => history.length)

  await swipe(page, { x: 80, y: 600, dx: 260, dy: 0 })

  await expect(page).toHaveURL('/calories?day=2026-11-08')
  await expect(page.getByRole('heading', { level: 1, name: 'Sun 8 Nov' })).toBeVisible()
  await expect(page.getByText('Onigiri 1 on 2026-11-08')).toBeInViewport()
  expect(await page.evaluate(() => history.length)).toBe(entries)
})

test('scrolls the Day picker with a swipe on it, staying on the Day', async ({ page }) => {
  await open(page)
  const picker = page.getByRole('group', { name: 'Day', exact: true })
  const before = await picker.evaluate((row) => row.scrollLeft)
  const box = (await picker.boundingBox())!

  await swipe(page, { x: 100, y: box.y + box.height / 2, dx: 200, dy: 0 })

  await expect.poll(() => picker.evaluate((row) => row.scrollLeft)).toBeLessThan(before)
  await expect(page).toHaveURL('/calories')
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
})

test('scrolls the Day with a mostly vertical drag, staying on it', async ({ page }) => {
  await open(page)

  await swipe(page, { x: 200, y: 700, dx: -30, dy: -300 })

  await expect(page.getByText('Onigiri 1 on 2026-11-09')).not.toBeInViewport()
  await expect(page).toHaveURL('/calories')
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeInViewport()
})

test('goes back from Meals to the Day scrolled as it was left', async ({ page }) => {
  await open(page)
  // Today, the last of the Days, which scroll on their own.
  const today = page.getByRole('group', { name: 'Days' }).locator('xpath=div[8]')
  const where = await today.evaluate((day) => {
    day.scrollTo(0, 400)
    return day.scrollTop
  })
  expect(where).toBeGreaterThan(300)

  await page.getByRole('link', { name: 'Meals' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Meals' })).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: 'Today' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
  await expect.poll(() => today.evaluate((day) => day.scrollTop)).toBe(where)
})
