import { createContext } from 'react'

// Where the screens of every strip that keeps its places (SnapStrip's `keepsPlaces`) were scrolled, by
// history entry (location.key), for going back to them. The shell provides it
// (src/core/shell/Layout.tsx), so it outlives the screens.
export const PlacesContext = createContext<Map<string, number[]> | null>(null)
