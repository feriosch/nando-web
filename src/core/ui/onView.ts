import { createContext } from 'react'

// Whether a screen is the one on view. Every screen is, except the two Main Tab Screens drawn beside
// it in the strip (src/core/shell/MainTabs.tsx, ADR 0019), out of reach until a swipe settles on one.
export const OnViewContext = createContext(true)
