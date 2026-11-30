import { useContext, useEffect, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { SnapStrip } from '../ui/SnapStrip'
import { mainTabIndex, mainTabPaths, StripContext, swipedState } from './mainTabs'

// The Main Tab Screens, Home, Modules and Settings, side by side in one strip the Owner swipes
// across (ADR 0019). The screen on view is drawn first and the other two right after, so opening Nando
// is no slower; those two are out of reach (inert) until a swipe settles on one, which replaces the
// address with that screen's. The tab bar highlights the screen the strip is nearest, and a tap on
// the tab of the screen on view scrolls it to its top.
export function MainTabs({ screens }: { screens: ReactNode[] }) {
  const at = mainTabIndex(useLocation().pathname)
  const navigate = useNavigate()
  const shared = useContext(StripContext)
  const setNearest = shared?.setNearest
  // Gone from the Main Tab Screens, the tab bar goes by the address alone.
  useEffect(() => () => setNearest?.(null), [setNearest])

  return (
    <SnapStrip
      screens={screens}
      at={at}
      reach={screens.length}
      onSettle={(index) => navigate(mainTabPaths[index], { replace: true, state: swipedState })}
      onNearest={setNearest}
      onTop={shared?.onTop}
      places={shared?.places}
      className="fixed inset-0"
      paneClassName="bg-bg px-4 pt-[env(safe-area-inset-top)] pb-[calc(76px+env(safe-area-inset-bottom))]"
    />
  )
}
