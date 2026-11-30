import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { OnViewContext } from './onView'
import { PlacesContext } from './places'

// Screens side by side in one strip the Owner swipes across, the Main Tab Screens' (ADR 0019) and the
// Calories Day view's Days (ADR 0020). Safari tracks the finger and snaps the strip to one screen at a
// time; each screen scrolls on its own.
//
// - `at` is the screen on view, as the address says. The strip follows it: opened, it's there at once;
//   when `at` changes otherwise (a tap), it scrolls across. When a swipe settles on another screen,
//   `onSettle` hears which, to replace the address with it.
// - `onNearest` hears the screen the strip is nearest while it moves, for a highlight that moves once
//   a swipe is past halfway; while a tap scrolls it across, the screen tapped.
// - The screen on view is drawn first; a frame later, those within `reach` of it, and later any the
//   strip comes within `reach` of. Screens off view are inert.
// - `onTop` is handed how to scroll the screen on view to its top, for a tap on its own tab.
// - With `keepsPlaces`, the strip keeps where each screen is scrolled by history entry, in the
//   PlacesContext the shell provides: going back to it returns each where it was; arriving afresh,
//   all are at their tops. A string names which screens the strip shows (such as the Days of one
//   Editable Window), so places kept while it showed others aren't given to these.
export function SnapStrip({
  screens,
  at,
  onSettle,
  onNearest,
  onTop,
  keepsPlaces = false,
  reach = 1,
  label,
  className = '',
  paneClassName = '',
}: {
  screens: ReactNode[]
  at: number
  onSettle: (index: number) => void
  onNearest?: (index: number) => void
  onTop?: (scroll: (() => void) | null) => void
  keepsPlaces?: boolean | string
  reach?: number
  label?: string
  className?: string
  paneClassName?: string
}) {
  const { key: entry } = useLocation()
  // Where the strip keeps its places: its history entry, and the screens it shows when it names them.
  const key = typeof keepsPlaces === 'string' ? `${entry} ${keepsPlaces}` : entry
  const shared = useContext(PlacesContext)
  const places = keepsPlaces !== false ? shared : undefined
  const strip = useRef<HTMLDivElement>(null)
  const panes = useRef<(HTMLDivElement | null)[]>([])
  const contents = useRef<(HTMLDivElement | null)[]>([])
  // The latest callbacks, for the strip's listeners.
  const heard = useRef({ onSettle, onNearest })
  useLayoutEffect(() => {
    heard.current = { onSettle, onNearest }
  })

  // The screen the strip is nearest, for drawing the screens it comes near.
  const [near, setNear] = useState(at)
  const nearTo = (index: number) => {
    setNear(index)
    heard.current.onNearest?.(index)
  }

  // As on an iPhone, the screens open at their tops, and going back to them returns each to where it
  // was. The strip keeps where each is scrolled as the Owner scrolls it, under its history entry; a
  // swipe replaces the entry, which takes it over. Nothing is kept as the strip goes, so effects that
  // run twice (React's StrictMode) can't keep a screen half restored.
  const navigationType = useNavigationType()
  const arrival = useRef({ key, back: navigationType === 'POP' })
  const tops = useRef<number[] | null>(null)
  // How to let go of each screen being held where it was, for a tap scrolling it up.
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
  const keptAt = useRef<string | null>(null)
  useEffect(() => {
    if (!places || !tops.current) return
    // A swipe that replaced the history entry the strip was kept under leaves nothing to go back to.
    if (keptAt.current !== null && keptAt.current !== key && navigationType === 'REPLACE') places.delete(keptAt.current)
    keptAt.current = key
    places.delete(key)
    places.set(key, tops.current)
    // Every swipe and tap makes a history entry: only the latest are kept, oldest let go first.
    for (const old of places.keys()) {
      if (places.size <= keptPlaces) break
      places.delete(old)
    }
  }, [key, navigationType, places])

  // The screens within reach, once the one on view has appeared, and those the strip comes near.
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  const [drawn, setDrawn] = useState<ReadonlySet<number>>(() => new Set([at]))
  const wanted = screens
    .map((_, i) => i)
    .filter((i) => i === at || (ready && (Math.abs(i - at) <= reach || Math.abs(i - near) <= reach)))
  if (wanted.some((i) => !drawn.has(i))) setDrawn(new Set([...drawn, ...wanted]))

  // The screen a tap is scrolling the strip to, until it gets there: it stays the nearest meanwhile,
  // rather than each screen the strip passes.
  const tapped = useRef<number | null>(null)

  // The strip follows `at`: opened, it's there at once; otherwise it scrolls across. A swipe that
  // settled has already brought it there.
  const opened = useRef(false)
  useLayoutEffect(() => {
    const element = strip.current
    if (!element) return
    const width = element.clientWidth
    nearTo(at)
    if (!opened.current) {
      opened.current = true
      element.scrollLeft = at * width
      return
    }
    if (width && Math.round(element.scrollLeft / width) === at) return
    tapped.current = scrollAcross(element, at * width) ? at : null
  }, [at])

  // A tap on the tab of the screen on view scrolls that screen to its top.
  useEffect(() => {
    onTop?.(() => {
      const pane = panes.current[at]
      // No longer held where it was, so its content loading can't pull it back down.
      holds.current[at]?.()
      if (pane) scrollUp(pane)
    })
    return () => onTop?.(null)
  }, [at, onTop])

  // As the Owner swipes, the strip says which screen it's nearest; once it settles on another, it says
  // which.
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
      if (settled !== at) heard.current.onSettle(settled)
    }
    // Where the browser doesn't say when a scroll has ended, it has once the strip stops moving.
    const native = 'onscrollend' in window
    let stopped: ReturnType<typeof setTimeout> | undefined
    const scrolled = () => {
      const width = element.clientWidth
      if (width && tapped.current === null) {
        const nearest = Math.round(element.scrollLeft / width)
        setNear(nearest)
        heard.current.onNearest?.(nearest)
      }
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
  }, [at])

  return (
    <div
      ref={strip}
      role={label ? 'group' : undefined}
      aria-label={label}
      className={`flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {screens.map((screen, i) => (
        <div
          key={i}
          ref={(pane) => {
            panes.current[i] = pane
          }}
          inert={i !== at}
          aria-hidden={i !== at || undefined}
          className={`h-full w-full shrink-0 snap-start snap-always overflow-y-auto ${paneClassName}`}
        >
          <div
            ref={(content) => {
              contents.current[i] = content
            }}
          >
            {(drawn.has(i) || wanted.includes(i)) && <OnViewContext value={i === at}>{screen}</OnViewContext>}
          </div>
        </div>
      ))}
    </div>
  )
}

// How many history entries the strips keep where their screens were scrolled, for going back to them.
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

// Scrolls a screen to its top.
function scrollUp(pane: HTMLElement) {
  if (smoothly(pane)) pane.scrollTo({ top: 0, behavior: 'smooth' })
  else pane.scrollTop = 0
}

// Scrolls a screen gone back to down to `top`, and holds it there while its content loads, which would
// otherwise leave it short: data loading, and screens off view, drawn a frame later. Lets go once
// there, or once the Owner touches or scrolls that screen (a finger, a wheel or keys), and says so with
// `released`. Returns how to let go sooner. jsdom has no ResizeObserver, and doesn't limit scrollTop
// to the content.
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
