import { expect, test, type Page } from '@playwright/test'
import { settings } from './draw'

// The Main Tab Screens, Home, Modules and Settings, side by side in one strip (ADR 0019), swiped with
// a finger in a real browser: the strip snaps to a screen, and the address follows it, replaced.

async function fakeApi(page: Page) {
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => {
      const { pathname } = new URL(route.request().url())
      if (pathname === '/api/settings') return route.fulfill({ json: settings })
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
