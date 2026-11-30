import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { OnViewContext } from '../ui/onView'
import { mainTabIndex, mainTabPaths, StripContext, swipedState } from './mainTabs'

// The Main Tab Screens, Home, Modules and Settings, side by side in one strip the Owner swipes
// across (ADR 0019). Safari tracks the finger and snaps the strip to one screen at a time; each screen
// scrolls on its own. The screen on view is drawn first and the other two right after, so opening
// Nando is no slower; those two are out of reach (inert) until a swipe settles on one, which replaces
// the address with that screen's.
export function MainTabs({ screens }: { screens: ReactNode[] }) {
  const at = mainTabIndex(useLocation().pathname)
  const navigate = useNavigate()
  const shared = useContext(StripContext)
  const setNearest = shared?.setNearest
  const onTop = shared?.onTop
  const strip = useRef<HTMLDivElement>(null)
  const panes = useRef<(HTMLDivElement | null)[]>([])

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
          {(i === at || all) && <OnViewContext value={i === at}>{screen}</OnViewContext>}
        </div>
      ))}
    </div>
  )
}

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
