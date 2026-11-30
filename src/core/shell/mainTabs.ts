import { createContext } from 'react'
import type { NavigationType } from 'react-router'

// The Main Tab Screens' routes, in the strip's order: Home, Modules, Settings (ADR 0019).
export const mainTabPaths = ['/', '/modules', '/settings'] as const

// Where `pathname` sits in the strip, or -1 when it isn't a Main Tab Screen.
export function mainTabIndex(pathname: string): number {
  return mainTabPaths.indexOf(pathname as (typeof mainTabPaths)[number])
}

// The history state of a Main Tab Screen a swipe settled on: the swipe replaced the address with it.
export const swipedState = { mainTabSwipe: true }

// Whether the screen on view was reached by a swipe across the strip, rather than opened, or gone
// back to.
export function reachedBySwipe(state: unknown, type: NavigationType): boolean {
  return type === 'REPLACE' && typeof state === 'object' && state !== null && 'mainTabSwipe' in state
}

// What the strip shares with the tab bar (src/core/shell/Layout.tsx provides it): the Main Tab Screen
// it's nearest while it moves, which the tab bar highlights once a swipe is past halfway, before the
// address follows; and, for a tap on the tab of the screen on view, scrolling that screen to its top,
// which the strip hands over with `onTop`.
export type Strip = {
  nearest: number | null
  setNearest: (index: number | null) => void
  onTop: (scroll: (() => void) | null) => void
  scrollToTop: () => void
  // Where each Main Tab Screen was scrolled when the strip was left, by history entry
  // (location.key), for going back to it.
  places: Map<string, number[]>
}

export const StripContext = createContext<Strip | null>(null)
