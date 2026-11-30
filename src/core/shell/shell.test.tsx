import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApiClient } from '../api/client'
import type { Passkeys } from '../identity/passkeys'
import type { Module, Registry } from '../module'
import { fakeApi, renderApp, withProviders } from '../../test/app'
import { useBackLink } from '../ui/cameFrom'
import { ScreenHeader } from '../ui/ScreenHeader'
import { appVersionLabel } from '../version'
import { createRoutes } from './routes'

function renderShell(registry: Registry, path = '/') {
  const router = createMemoryRouter(createRoutes(registry), { initialEntries: [path] })
  const api = createApiClient({ baseUrl: 'https://api.example.com', fetch: async () => new Response(null, { status: 204 }) })
  const passkeys: Passkeys = {
    get: () => Promise.reject(new Error('no Passkeys in the shell tests')),
    create: () => Promise.reject(new Error('no Passkeys in the shell tests')),
  }
  render(withProviders(<RouterProvider router={router} />, { api, passkeys }))
  return router
}

const registry: Registry = {
  core: {
    homeCards: [{ id: 'body', Component: () => <p>Latest Weigh-in: 72 kg</p> }],
    settingsSections: [
      { id: 'body', title: 'Body', Component: () => <label>Height (cm)<input /></label> },
    ],
  },
  modules: [
    {
      id: 'calories',
      name: 'Calories',
      path: '/calories',
      theme: 'theme-calories',
      icon: () => <svg />,
      routes: [{ index: true, element: <h1>Today's Entries</h1> }],
      homeCards: [{ id: 'calories', Component: () => <p>1200 / 1800 kcal</p> }],
      settingsSections: [
        { id: 'calories', title: 'Calories', Component: () => <label>Daily Limit (kcal)<input /></label> },
      ],
    },
  ],
}

// A Module with one screen, a heading with its name.
function module(name: string): Module {
  const id = name.toLowerCase()
  return {
    id,
    name,
    path: `/${id}`,
    theme: `theme-${id}`,
    icon: () => <svg />,
    routes: [{ index: true, element: <h1>{name} screen</h1> }],
    homeCards: [],
    settingsSections: [],
  }
}

function withModules(...names: string[]): Registry {
  return { core: { homeCards: [], settingsSections: [] }, modules: names.map(module) }
}

// The Main Tab Screens' strip once all three are drawn, as wide as the iPhone 17's screen: jsdom lays
// nothing out.
async function drawnStrip() {
  for (const title of ['Home', 'Modules', 'Settings']) await screen.findByRole('heading', { level: 1, name: title, hidden: true })
  const strip = screen.getByRole('main').firstElementChild as HTMLElement
  Object.defineProperty(strip, 'clientWidth', { configurable: true, value: 402 })
  return strip
}

// The Owner swipes the Main Tab Screens' strip until it settles on screen `index`: jsdom lays nothing
// out, so the strip gets the iPhone's width, its scroll position is set, and it reports the scroll and
// its end as Safari does.
async function swipeTo(index: number) {
  const strip = await drawnStrip()
  act(() => {
    strip.scrollLeft = index * 402
    strip.dispatchEvent(new Event('scroll'))
    strip.dispatchEvent(new Event('scrollend'))
  })
}

// The Main Tab Screen titled `title` in the strip, which scrolls on its own.
function mainTabScreen(title: string) {
  return screen.getByRole('heading', { level: 1, name: title, hidden: true }).closest('main > div > div') as HTMLElement
}

// The Owner scrolls the Main Tab Screen titled `title` to `top`: jsdom fires no scroll event of its own.
function scrollScreen(title: string, top: number) {
  const pane = mainTabScreen(title)
  act(() => {
    pane.scrollTop = top
    pane.dispatchEvent(new Event('scroll'))
  })
}

// A Habits screen whose usual back link is Habits, opened from a Main Tab Screen instead, and a
// registry where Home and Settings each have a link to it.
function Streak() {
  return <ScreenHeader back={useBackLink({ to: '/habits', label: 'Habits' })} title="Streak" />
}
const streaks: Registry = {
  core: {
    homeCards: [{ id: 'streak', Component: () => <Link to="/habits/streaks/7">Reading streak</Link> }],
    settingsSections: [{ id: 'streaks', title: 'Streaks', Component: () => <Link to="/habits/streaks/8">Running streak</Link> }],
  },
  modules: [{ ...module('Habits'), routes: [{ path: 'streaks/:id', element: <Streak /> }] }],
}

function tabNames() {
  return within(screen.getByRole('navigation', { name: 'Tabs' }))
    .getAllByRole('link')
    .map((link) => link.textContent)
}

describe('Core shell', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows Home Cards from Core and every Module on Home, Core first', () => {
    renderShell(registry, '/')

    const home = screen.getByRole('main')
    const cards = within(home).getAllByRole('article')
    expect(cards.map((card) => card.textContent)).toEqual([
      'Latest Weigh-in: 72 kg',
      '1200 / 1800 kcal',
    ])
  })

  it('dates Home with today in the Owner Time Zone', async () => {
    // Sunday 8 November, 20:00 UTC: already Monday 9 November in Tokyo.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-08T20:00:00Z'))
    const { api } = fakeApi({
      'GET /api/settings': {
        status: 200,
        body: { timeZone: 'Asia/Tokyo', heightCm: 175 },
      },
    })
    renderApp('/', api)

    expect(await screen.findByText('Monday, 9 November')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument()
  })

  it('shows every Settings Section on the Settings screen under its own heading, Core first', () => {
    renderShell(registry, '/settings')

    const settings = screen.getByRole('main')
    expect(within(settings).getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    const sections = within(settings).getAllByRole('heading', { level: 2 })
    expect(sections.map((heading) => heading.textContent)).toEqual(['Body', 'Calories'])
    expect(within(settings).getByLabelText('Height (cm)')).toBeInTheDocument()
    expect(within(settings).getByLabelText('Daily Limit (kcal)')).toBeInTheDocument()
  })

  it("ends the Settings screen with the app's version", () => {
    renderShell(registry, '/settings')

    // versionLabel itself, with and without a build number, is covered in version.test.ts.
    expect(within(screen.getByRole('main')).getByText(appVersionLabel)).toBeInTheDocument()
  })

  it.each([
    ['/', 'Home'],
    ['/modules', 'Modules'],
    ['/settings', 'Settings'],
  ])('draws the three Main Tab Screens side by side on %s, only %s reachable', async (path, onView) => {
    renderShell(registry, path)

    expect(screen.getAllByRole('heading', { level: 1 }).map((heading) => heading.textContent)).toEqual([onView])
    // The other two are drawn right after, out of reach until a swipe settles on one.
    for (const title of ['Home', 'Modules', 'Settings']) {
      const heading = await screen.findByRole('heading', { level: 1, name: title, hidden: true })
      if (title === onView) expect(heading.closest('[inert]')).toBeNull()
      else expect(heading.closest('[inert]')).not.toBeNull()
    }
  })

  it('names the back link of a screen opened from a Main Tab Screen after that screen', async () => {
    const user = userEvent.setup()
    // A Habits screen whose usual back link is Habits, opened from a Home Card instead.
    function Streak() {
      return <ScreenHeader back={useBackLink({ to: '/habits', label: 'Habits' })} title="Streak" />
    }
    renderShell({
      core: { homeCards: [{ id: 'streak', Component: () => <Link to="/habits/streaks/7">Reading streak</Link> }], settingsSections: [] },
      modules: [{ ...module('Habits'), routes: [{ path: 'streaks/:id', element: <Streak /> }] }],
    })
    // All three Main Tab Screens drawn.
    await screen.findByRole('heading', { level: 1, name: 'Settings', hidden: true })

    await user.click(screen.getByRole('link', { name: 'Reading streak' }))

    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
  })

  it('replaces the address with the Main Tab Screen a swipe settles on', async () => {
    const router = renderShell(registry, '/')

    await swipeTo(1)

    expect(router.state.location.pathname).toBe('/modules')
    expect(router.state.historyAction).toBe('REPLACE')
    expect(screen.getAllByRole('heading', { level: 1 }).map((heading) => heading.textContent)).toEqual(['Modules'])
    const tabs = screen.getByRole('navigation', { name: 'Tabs' })
    expect(within(tabs).getByRole('link', { name: 'Modules' })).toHaveAttribute('aria-current', 'page')
  })

  it('waits for the strip to rest on a screen before replacing the address', async () => {
    const router = renderShell(registry, '/')
    const strip = await drawnStrip()

    // The strip stopped between Home and Modules, the Owner's finger still on it.
    act(() => {
      strip.scrollLeft = 0.6 * 402
      strip.dispatchEvent(new Event('scrollend'))
    })

    expect(router.state.location.pathname).toBe('/')
  })

  it('keeps the Module screen the Modules tab returns to when a swipe crosses the Modules screen', async () => {
    const user = userEvent.setup()
    const router = renderShell(withModules('Calories'), '/calories')
    const tabs = screen.getByRole('navigation', { name: 'Tabs' })
    await user.click(within(tabs).getByRole('link', { name: 'Home' }))

    // On to Settings, which lands on the Modules screen on the way.
    await swipeTo(1)
    await swipeTo(2)
    expect(router.state.location.pathname).toBe('/settings')

    await user.click(within(tabs).getByRole('link', { name: 'Modules' }))
    expect(router.state.location.pathname).toBe('/calories')
  })

  it("moves the tab bar's highlight to the next tab once a swipe is past halfway", async () => {
    const router = renderShell(registry, '/')
    const strip = await drawnStrip()
    const tabs = screen.getByRole('navigation', { name: 'Tabs' })
    const scrollTo = (left: number) =>
      act(() => {
        strip.scrollLeft = left
        strip.dispatchEvent(new Event('scroll'))
      })

    scrollTo(0.4 * 402)
    expect(within(tabs).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')

    scrollTo(0.6 * 402)
    expect(within(tabs).getByRole('link', { name: 'Modules' })).toHaveAttribute('aria-current', 'page')
    expect(within(tabs).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
    // Still mid-swipe: the address waits for it to settle.
    expect(router.state.location.pathname).toBe('/')
  })

  it('scrolls the strip to the Main Tab Screen whose tab is tapped', async () => {
    const user = userEvent.setup()
    const router = renderShell(registry, '/')
    const strip = await drawnStrip()
    const tabs = screen.getByRole('navigation', { name: 'Tabs' })

    await user.click(within(tabs).getByRole('link', { name: 'Settings' }))

    expect(strip.scrollLeft).toBe(2 * 402)
    expect(router.state.location.pathname).toBe('/settings')
    expect(screen.getAllByRole('heading', { level: 1 }).map((heading) => heading.textContent)).toEqual(['Settings'])
    expect(within(tabs).getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
  })

  it('scrolls the Main Tab Screen on view to its top when its own tab is tapped', async () => {
    const user = userEvent.setup()
    const router = renderShell(registry, '/settings')
    await drawnStrip()
    const settings = screen.getByRole('heading', { level: 1, name: 'Settings' }).closest('main > div > div') as HTMLElement
    settings.scrollTop = 500

    await user.click(within(screen.getByRole('navigation', { name: 'Tabs' })).getByRole('link', { name: 'Settings' }))

    expect(settings.scrollTop).toBe(0)
    expect(router.state.location.pathname).toBe('/settings')
    expect(router.state.historyAction).toBe('POP')
  })

  it('goes back to Home scrolled as it was left, from a screen opened from a Home Card', async () => {
    const user = userEvent.setup()
    renderShell(streaks)
    await drawnStrip()
    scrollScreen('Home', 500)

    await user.click(screen.getByRole('link', { name: 'Reading streak' }))
    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Home' }))

    await drawnStrip()
    expect(mainTabScreen('Home').scrollTop).toBe(500)
  })

  it('goes back to every Main Tab Screen as it was left, on the screen that was on view', async () => {
    const user = userEvent.setup()
    const router = renderShell(streaks)
    await drawnStrip()
    scrollScreen('Home', 300)
    await swipeTo(2)
    scrollScreen('Settings', 700)

    await user.click(screen.getByRole('link', { name: 'Running streak' }))
    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Settings' }))

    await drawnStrip()
    expect(router.state.location.pathname).toBe('/settings')
    expect(screen.getAllByRole('heading', { level: 1 }).map((heading) => heading.textContent)).toEqual(['Settings'])
    expect(mainTabScreen('Home').scrollTop).toBe(300)
    expect(mainTabScreen('Settings').scrollTop).toBe(700)
  })

  it('lets go of a screen gone back to when its tab scrolls it up, though its content was still loading', async () => {
    // jsdom lays nothing out: here a screen can't scroll past `limit`, as if its content ended there,
    // and a ResizeObserver reports the content growing when `grow` is called.
    let limit = Infinity
    const scrollTop = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')!
    Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
      configurable: true,
      get() {
        return scrollTop.get!.call(this)
      },
      set(top: number) {
        scrollTop.set!.call(this, Math.min(top, limit))
      },
    })
    const watching = new Set<() => void>()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly report: () => void
        constructor(callback: () => void) {
          this.report = () => callback()
        }
        observe() {
          watching.add(this.report)
        }
        disconnect() {
          watching.delete(this.report)
        }
      },
    )
    const grow = () => act(() => [...watching].forEach((report) => report()))
    try {
      const user = userEvent.setup()
      renderShell(streaks)
      await drawnStrip()
      scrollScreen('Home', 500)
      await user.click(screen.getByRole('link', { name: 'Reading streak' }))

      // Back to Home, its content still loading: held as far down as it goes.
      limit = 200
      await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Home' }))
      await drawnStrip()
      expect(mainTabScreen('Home').scrollTop).toBe(200)

      await user.click(within(screen.getByRole('navigation', { name: 'Tabs' })).getByRole('link', { name: 'Home' }))
      expect(mainTabScreen('Home').scrollTop).toBe(0)

      // Its content loaded, it stays at the top the Owner asked for.
      limit = Infinity
      grow()
      expect(mainTabScreen('Home').scrollTop).toBe(0)
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollTop')
      vi.unstubAllGlobals()
    }
  })

  it('opens the Main Tab Screens at their tops when a tab opens them afresh', async () => {
    const user = userEvent.setup()
    renderShell(streaks)
    await drawnStrip()
    scrollScreen('Home', 500)
    await user.click(screen.getByRole('link', { name: 'Reading streak' }))

    await user.click(within(screen.getByRole('navigation', { name: 'Tabs' })).getByRole('link', { name: 'Home' }))

    await drawnStrip()
    expect(mainTabScreen('Home').scrollTop).toBe(0)
  })

  it('has a tab bar with Home, Modules and Settings, whatever the number of Modules', () => {
    renderShell(withModules('Calories'), '/')
    expect(tabNames()).toEqual(['Home', 'Modules', 'Settings'])
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    cleanup()

    renderShell(withModules('Calories', 'Habits', 'Money', 'Reading', 'Sleep'), '/')
    expect(tabNames()).toEqual(['Home', 'Modules', 'Settings'])
  })

  it('opens the Modules screen from its tab, listing every Module, and a Module opens with Modules still current', async () => {
    const user = userEvent.setup()
    const router = renderShell(withModules('Calories', 'Habits', 'Money', 'Reading', 'Sleep'), '/')

    const tabs = screen.getByRole('navigation', { name: 'Tabs' })
    await user.click(within(tabs).getByRole('link', { name: 'Modules' }))

    const modules = screen.getByRole('main')
    expect(within(modules).getByRole('heading', { level: 1, name: 'Modules' })).toBeInTheDocument()
    expect(within(modules).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Calories',
      'Habits',
      'Money',
      'Reading',
      'Sleep',
    ])
    expect(within(tabs).getByRole('link', { name: 'Modules' })).toHaveAttribute('aria-current', 'page')

    await user.click(within(modules).getByRole('link', { name: 'Reading' }))

    expect(router.state.location.pathname).toBe('/reading')
    expect(screen.getByRole('heading', { name: 'Reading screen' })).toBeInTheDocument()
    expect(within(tabs).getByRole('link', { name: 'Modules' })).toHaveAttribute('aria-current', 'page')
    expect(within(tabs).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('returns to the last Module screen from the Modules tab, and opens the Modules screen when tapped on a Module', async () => {
    const user = userEvent.setup()
    const habits: Module = {
      ...module('Habits'),
      routes: [{ path: 'streaks/:id', element: <h1>Streak page</h1> }],
    }
    const router = renderShell({ core: { homeCards: [], settingsSections: [] }, modules: [module('Calories'), habits] }, '/')
    const tabs = screen.getByRole('navigation', { name: 'Tabs' })

    // With no Module visited yet, it opens the Modules screen.
    await user.click(within(tabs).getByRole('link', { name: 'Modules' }))
    expect(router.state.location.pathname).toBe('/modules')

    await router.navigate('/habits/streaks/7')
    await user.click(within(tabs).getByRole('link', { name: 'Home' }))
    expect(router.state.location.pathname).toBe('/')

    await user.click(within(tabs).getByRole('link', { name: 'Modules' }))
    expect(router.state.location.pathname).toBe('/habits/streaks/7')
    expect(screen.getByRole('heading', { name: 'Streak page' })).toBeInTheDocument()

    await user.click(within(tabs).getByRole('link', { name: 'Modules' }))
    expect(router.state.location.pathname).toBe('/modules')

    // Back on the Modules screen, the tab keeps it there.
    await user.click(within(tabs).getByRole('link', { name: 'Settings' }))
    await user.click(within(tabs).getByRole('link', { name: 'Modules' }))
    expect(router.state.location.pathname).toBe('/modules')
  })
})
