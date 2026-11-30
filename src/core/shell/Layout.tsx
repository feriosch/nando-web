import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router'
import { syncThemeColor } from '../appearance/appearance'
import type { Module } from '../module'
import { useApi } from '../services'
import { JourneyContext, useRecordJourney } from '../ui/cameFrom'
import { PlacesContext } from '../ui/places'
import { StripContext } from './mainTabs'
import { TabBar } from './TabBar'
import { coreTheme, themeAt } from './theme'

// Every signed-in screen: the screen on view, in its theme, over the tab bar, which takes the same theme.
export function Layout({ modules }: { modules: Module[] }) {
  const api = useApi()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const journey = useRecordJourney()
  const [nearest, setNearest] = useState<number | null>(null)
  const toTop = useRef<(() => void) | null>(null)
  const [places] = useState(() => new Map<string, number[]>())
  const strip = useMemo(
    () => ({
      nearest,
      setNearest,
      onTop: (scroll: (() => void) | null) => {
        toTop.current = scroll
      },
      scrollToTop: () => toTop.current?.(),
    }),
    [nearest],
  )

  // Any 401 from the API means the Session is gone: back to sign-in.
  useEffect(() => api.onUnauthorized(() => navigate('/sign-in', { replace: true })), [api, navigate])

  return (
    // Room at the bottom for the tab bar, which sits over the end of the screen.
    <ScreenFrame theme={themeAt(pathname, modules)} bottom="pb-[calc(76px+env(safe-area-inset-bottom))]">
      <StripContext value={strip}>
        <PlacesContext value={places}>
          <main>
            <JourneyContext.Provider value={journey}>
              <Outlet />
            </JourneyContext.Provider>
          </main>
          <TabBar modules={modules} />
        </PlacesContext>
      </StripContext>
      {/* As on an iPhone: a screen opens at its top, and going back returns to where it was. */}
      <ScrollRestoration />
    </ScreenFrame>
  )
}

// Sign-in and enrolment: Core's theme, with no tab bar. A flex column, so a screen can fill it with `flex-1`.
export function SignedOut({ children }: { children: ReactNode }) {
  return (
    <ScreenFrame theme={coreTheme} bottom="pb-[env(safe-area-inset-bottom)]" className="flex flex-col">
      {children}
    </ScreenFrame>
  )
}

// A screen in `theme`, clear of the safe areas, with 16px side margins. <body> takes the same theme,
// so iOS's rubber-band overscroll shows the screen's own background, and so does the browser's chrome.
function ScreenFrame({
  theme,
  bottom,
  className = '',
  children,
}: {
  theme: string
  bottom: string
  className?: string
  children: ReactNode
}) {
  const frame = useRef<HTMLDivElement>(null)
  useEffect(() => {
    document.body.className = theme
    syncThemeColor(frame.current)
  }, [theme])
  return (
    <div ref={frame} data-screen className={`${theme} min-h-dvh bg-bg px-4 pt-[env(safe-area-inset-top)] ${bottom} font-sans text-ink ${className}`}>
      {children}
    </div>
  )
}
