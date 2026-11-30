import type { Page } from '@playwright/test'

// A finger put down at (x, y), dragged by (dx, dy) over a few frames and lifted, as touch events:
// Chromium scrolls as on a phone, so a strip (ADR 0019, 0020) moves and snaps under it.
export async function swipe(page: Page, { x, y, dx, dy }: { x: number; y: number; dx: number; dy: number }) {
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
