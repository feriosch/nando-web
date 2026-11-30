import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import { OnViewContext } from '../ui/onView'
import { mainTabIndex, mainTabPaths, StripContext, swipedState } from './mainTabs'

// The Main Tab Screens, Home, Modules and Settings, side by side in one strip the Owner swipes
// across (ADR 0019). Safari tracks the finger and snaps the strip to one screen at a time; each screen
// scrolls on its own. The screen on view is drawn first and the other two right after, so opening
// Nando is no slower; those two are out of reach (inert) until a swipe settles on one, which replaces
// the address with that screen's.
export function MainTabs({ screens }: { screens: ReactNode[] }) {
  const { pathname, key } = useLocation()
  const at = mainTabIndex(pathname)
  const navigate = useNavigate()
  const shared = useContext(StripContext)
  const setNearest = shared?.setNearest
  const onTop = shared?.onTop
  const places = shared?.places
  const strip = useRef<HTMLDivElement>(null)
  const panes = useRef<(HTMLDivElement | null)[]>([])
  const contents = useRef<(HTMLDivElement | null)[]>([])

  // As on an iPhone, the Main Tab Screens open at their tops, and going back to them returns each to
  // where it was. The strip keeps where each is scrolled as the Owner scrolls it, under its history
  // entry; a swipe replaces the entry, which takes it over. Nothing is kept as the strip goes, so
  // effects that run twice (React's StrictMode) can't keep a screen half restored.
  const navigationType = useNavigationType()
  const arrival = useRef({ key, back: navigationType === 'POP' })
  const tops = useRef<number[] | null>(null)
  // How to let go of each screen being held where it was, for a tap on its tab scrolling it up.
  const holds = useRef<(() => void)[]>([])
  useLayoutEffect(() => {
    if (!places) return
    const saved = arrival.current.back ? places.get(arrival.current.key) : undefined
    const live = saved ? [...saved] : panes.current.map(() => 0)
    tops.current = live
    // A screen being held where it was isn't the Owner scrolling it.
    const held = new Set<number>()
    const releases = saved
      ? live.map((top, i) => {
          const pane = panes.current[i]
          const content = contents.current[i]
          if (!pane || !content) return () => {}
          held.add(i)
          return holdAt(pane, content, top, () => held.delete(i))
        })
      : []
    holds.current = releases
    const unlisten = panes.current.map((pane, i) => {
      if (!pane) return () => {}
      const scrolled = () => {
        if (!held.has(i)) live[i] = pane.scrollTop
      }
      pane.addEventListener('scroll', scrolled, { passive: true })
      return () => pane.removeEventListener('scroll', scrolled)
    })
    return () => {
      releases.forEach((release) => release())
      holds.current = []
      unlisten.forEach((stop) => stop())
    }
  }, [places])
  useEffect(() => {
    if (!places || !tops.current) return
    places.delete(key)
    places.set(key, tops.current)
    // Every swipe and tab tap makes a history entry: only the latest are kept, oldest let go first.
    for (const old of places.keys()) {
      if (places.size <= keptPlaces) break
      places.delete(old)
    }
  }, [key, places])

  // The other two, once the one on view has appeared.
  const [all, setAll] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setAll(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  // The screen a tab tap is scrolling the strip to, until it gets there: its tab stays highlighted
  // meanwhile, rather than each screen the strip passes.
  const tapped = useRef<number | null>(null)

  // The strip follows the address: opened on a Main Tab Screen, it's there at once; a tab tap to
  // another scrolls it across. A swipe that settled has already brought it there.
  const opened = useRef(false)
  useLayoutEffect(() => {
    const element = strip.current
    if (!element) return
    const width = element.clientWidth
    setNearest?.(at)
    if (!opened.current) {
      opened.current = true
      element.scrollLeft = at * width
      return
    }
    if (width && Math.round(element.scrollLeft / width) === at) return
    tapped.current = scrollAcross(element, at * width) ? at : null
  }, [at, setNearest])
  // Gone from the Main Tab Screens, the tab bar goes by the address alone.
  useEffect(() => () => setNearest?.(null), [setNearest])

  // A tap on the tab of the screen on view scrolls that screen to its top, as on an iPhone.
  useEffect(() => {
    onTop?.(() => {
      const pane = panes.current[at]
      // No longer held where it was, so its content loading can't pull it back down.
      holds.current[at]?.()
      if (pane) scrollUp(pane)
    })
    return () => onTop?.(null)
  }, [at, onTop])

  // As the Owner swipes, the tab bar highlights the screen the strip is nearest; once it settles on
  // another screen, the address is replaced with that screen's.
  useEffect(() => {
    const element = strip.current
    if (!element) return
    const settle = () => {
      tapped.current = null
      const width = element.clientWidth
      if (!width) return
      const settled = Math.round(element.scrollLeft / width)
      // Only once the strip rests on a screen: a finger held still mid-swipe hasn't settled.
      if (Math.abs(element.scrollLeft - settled * width) > 1) return
      if (settled !== at) navigate(mainTabPaths[settled], { replace: true, state: swipedState })
    }
    // Where the browser doesn't say when a scroll has ended, it has once the strip stops moving.
    const native = 'onscrollend' in window
    let stopped: ReturnType<typeof setTimeout> | undefined
    const scrolled = () => {
      const width = element.clientWidth
      if (width && tapped.current === null) setNearest?.(Math.round(element.scrollLeft / width))
      if (native) return
      clearTimeout(stopped)
      stopped = setTimeout(settle, 120)
    }
    element.addEventListener('scroll', scrolled, { passive: true })
    element.addEventListener('scrollend', settle)
    return () => {
      clearTimeout(stopped)
      element.removeEventListener('scroll', scrolled)
      element.removeEventListener('scrollend', settle)
    }
  }, [at, navigate, setNearest])

  return (
    <div
      ref={strip}
      className="fixed inset-0 flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {screens.map((screen, i) => (
        <div
          key={i}
          ref={(pane) => {
            panes.current[i] = pane
          }}
          inert={i !== at}
          aria-hidden={i !== at || undefined}
          className="h-full w-full shrink-0 snap-start snap-always overflow-y-auto bg-bg px-4 pt-[env(safe-area-inset-top)] pb-[calc(76px+env(safe-area-inset-bottom))]"
        >
          <div
            ref={(content) => {
              contents.current[i] = content
            }}
          >
            {(i === at || all) && <OnViewContext value={i === at}>{screen}</OnViewContext>}
          </div>
        </div>
      ))}
    </div>
  )
}

// How many history entries the strip keeps where its screens were scrolled, for going back to them.
const keptPlaces = 50

// Whether to scroll `element` smoothly: not under reduced motion, nor in jsdom, which has no scrollTo
// on elements.
function smoothly(element: HTMLElement) {
  return typeof element.scrollTo === 'function' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

// Scrolls the strip across to `left`, and says whether it's still on its way.
function scrollAcross(strip: HTMLElement, left: number): boolean {
  const smooth = smoothly(strip)
  if (smooth) strip.scrollTo({ left, behavior: 'smooth' })
  else strip.scrollLeft = left
  return smooth
}

// Scrolls a Main Tab Screen to its top.
function scrollUp(pane: HTMLElement) {
  if (smoothly(pane)) pane.scrollTo({ top: 0, behavior: 'smooth' })
  else pane.scrollTop = 0
}

// Scrolls a Main Tab Screen gone back to down to `top`, and holds it there while its content loads,
// which would otherwise leave it short: Home Cards' data, and the screens off view, drawn a frame
// later. Lets go once there, or once the Owner touches or scrolls that screen (a finger, a wheel or
// keys), and says so with `released`. Returns how to let go sooner. jsdom has no ResizeObserver, and
// doesn't limit scrollTop to the content.
function holdAt(pane: HTMLElement, content: HTMLElement, top: number, released: () => void): () => void {
  pane.scrollTop = top
  if (Math.abs(pane.scrollTop - top) <= 1 || typeof ResizeObserver === 'undefined') {
    released()
    return () => {}
  }
  const observer = new ResizeObserver(() => {
    pane.scrollTop = top
    if (Math.abs(pane.scrollTop - top) <= 1) stop()
  })
  function stop() {
    observer.disconnect()
    pane.removeEventListener('touchstart', stop)
    pane.removeEventListener('wheel', stop)
    pane.removeEventListener('keydown', stop)
    released()
  }
  observer.observe(content)
  pane.addEventListener('touchstart', stop, { passive: true })
  pane.addEventListener('wheel', stop, { passive: true })
  pane.addEventListener('keydown', stop)
  return stop
}
